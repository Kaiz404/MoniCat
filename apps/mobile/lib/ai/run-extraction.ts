import {
  type CreateProposedTransaction,
  type CreateTransaction,
  decimalToMinor,
  type AiWalletContext,
  type ExtractResult,
  type RawNotification,
} from '@repo/types';
import { getWallets, walletsArePulled } from '@/lib/supabase/wallets';
import { getCategories } from '@/lib/supabase/categories';
import {
  createTransaction,
  getTransactions,
  transactionExists,
} from '@/lib/supabase/transactions';
import {
  createProposedTransaction,
  findProposalDuplicate,
  proposalExists,
} from '@/lib/supabase/proposed-transactions';
import {
  findProcessedAlert,
  isRepeatedAlert,
  pairCapture,
  toAbsorbedCapture,
} from '@/lib/proposals/pairing';
import { classifyMovement, isTrackedMovement } from '@/lib/ai/money-movement';
import { listAutoAddRules } from '@/lib/supabase/auto-add-rules';
import { getUserId } from '@/lib/supabase/client';
import { autoAddedPlaceColumns } from '@/lib/supabase/place-memories';
import { getAiClient } from '@/lib/ai/client';
import { type ProcessingQueueItem } from '@/lib/ai/processing-queue';
import {
  captureClues,
  extractDateContext,
  guessCategory,
  matchRoutine,
  resolveOccurredAt,
  alertKey,
  captureAlert,
  receiptFromExtraction,
  knownCurrencyCode,
} from '@repo/core';
import { saveProposalLocationSnapshot } from '@/lib/ai/proposal-location-cache';
import type { LocationSnapshot } from '@/lib/location/location-snapshot';
import {
  MONEY_PATTERN,
  groupedLines,
  notificationText,
  passesNotificationTransactionPrefilter,
} from '@/lib/notifications/notification-filter';
import {
  resolveNotificationPackageName,
  enrichNotificationPackage,
} from '@/lib/notifications/notification-package';
import {
  resolveNotificationCandidates,
  toAiWalletContext,
} from '@/lib/notifications/notification-routing';
import { getDefaultWalletId } from '@/lib/wallets/default-wallet';
import {
  FALLBACK_CURRENCY,
  finalizeProposalWallet,
} from '@/lib/wallets/proposal-wallet';

type TraceEvent = {
  stage: 'extraction' | 'extractor' | 'creator';
  event: string;
  details?: Record<string, unknown>;
};

type TraceLogger = (event: TraceEvent) => void;

/** Neither `created` nor `skipped`: the backend or the store failed, and the capture stays queued. */
export type RunExtractionResult = {
  created: boolean;
  skipped: boolean;
  reason: string;
  proposalId?: string;
  transactionId?: string;
  paired?: boolean;
  /** The rows a paired capture now lives in, which its save waits for. */
  pairedInto?: string[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function trace(
  logger: TraceLogger | undefined,
  stage: TraceEvent['stage'],
  event: string,
  details?: Record<string, unknown>,
) {
  try {
    logger?.({ stage, event, details });
  } catch {
    /* never break extraction */
  }
}

function summaryLines(notification: RawNotification): string | undefined {
  if (MONEY_PATTERN.test(notificationText({ ...notification, groupedMessages: [] })))
    return undefined;
  return groupedLines(notification).join('\n') || undefined;
}

/**
 * Exactly the fields `RawNotification` in apps/backend/internal/extract/types.go reads, with a
 * summary's grouped lines as its big text. Icons and images never leave the phone.
 */
function enrichNotificationForExtraction(
  notification: RawNotification & { packageName?: string },
): RawNotification {
  const {
    id,
    app,
    packageName,
    title,
    titleBig,
    text,
    bigText,
    subText,
    summaryText,
    extraInfoText,
    time,
    receivedAt,
  } = enrichNotificationPackage(notification);
  return {
    id,
    app,
    packageName,
    title,
    titleBig,
    text,
    bigText: bigText || summaryLines(notification),
    subText,
    summaryText,
    extraInfoText,
    time,
    receivedAt,
  };
}

type ProposalSource = {
  sourceType: 'text' | 'image' | 'notification';
  sourceText?: string | null;
  sourceImageUri?: string | null;
  sourceApp?: string | null;
  notificationTitle?: string | null;
  notificationBody?: string | null;
  notificationReceivedAt?: string | null;
  notificationKey?: string | null;
  /** When the user captured the input; relative dates resolve against it. */
  capturedAt: Date;
};

type Extraction = Extract<ExtractResult, { status: 'ok' }>['extraction'];

function proposalFromExtraction(source: ProposalSource, extraction: Extraction): CreateProposedTransaction {
  return {
    sourceType: source.sourceType,
    sourceApp: source.sourceApp ?? null,
    sourceText: source.sourceText ?? null,
    sourceImageUri: source.sourceImageUri ?? null,
    notificationTitle: source.notificationTitle ?? null,
    notificationBody: source.notificationBody ?? null,
    notificationReceivedAt: source.notificationReceivedAt ?? null,
    notificationKey: source.notificationKey ?? null,
    aiReasoning: extraction.reasoning,
    aiConfidence: extraction.confidence,
    walletId: extraction.walletId,
    walletHint: extraction.walletHint,
    transferToWalletId: extraction.transferToWalletId,
    transferToWalletHint: extraction.transferToWalletHint,
    amountMinor: extraction.amount == null ? null : decimalToMinor(extraction.amount),
    currency:
      (source.sourceType === 'notification' ? knownCurrencyCode(extraction.currency) : null) ??
      FALLBACK_CURRENCY,
    type: extraction.type,
    description:
      extraction.description ??
      (extraction.type === 'income'
        ? 'Income'
        : extraction.type === 'transfer'
          ? 'Transfer'
          : 'Expense'),
    merchant: extraction.type === 'transfer' ? null : extraction.merchant,
    categoryId: null,
    categoryHint: extraction.categoryHint,
    // Notifications arrive when the payment happens; processing may lag behind.
    transactionDate:
      source.notificationReceivedAt ?? resolveOccurredAt(extraction.occurredAt, source.capturedAt),
    status: 'pending',
    ...receiptLines(source.sourceType, extraction),
  };
}

function receiptLines(
  sourceType: ProposalSource['sourceType'],
  extraction: Extraction,
): Pick<CreateProposedTransaction, 'receipt'> {
  const receipt = sourceType === 'image' ? receiptFromExtraction(extraction) : null;
  return receipt && receipt.lines.length > 0 ? { receipt } : {};
}

/**
 * Location only counts for notifications: it is captured when the payment happens, while manual
 * entries are often logged elsewhere.
 */
async function persistProposal(
  proposal: CreateProposedTransaction,
  proposalId: string,
  phoneLocation: LocationSnapshot | null | undefined,
  logger?: TraceLogger,
): Promise<RunExtractionResult> {
  const automatic = proposal.sourceType === 'notification';
  try {
    const [history, categories, wallets, userId] = await Promise.all([
      getTransactions(),
      getCategories(),
      getWallets(),
      getUserId(),
    ]);
    // Intake snapshots while any wallet on the app records, and only now is the wallet known.
    const locationSnapshot =
      wallets.find((w) => w.id === proposal.walletId)?.recordLocation === false
        ? null
        : phoneLocation;
    if (automatic) {
      trace(logger, 'creator', 'location', {
        phone: phoneLocation ? 'yes' : 'none',
        kept: locationSnapshot ? 'yes' : 'wallet off or none',
      });
    }
    const movement = automatic
      ? classifyMovement(
          {
            text: [proposal.notificationTitle, proposal.notificationBody].filter(Boolean).join(' '),
            walletId: proposal.walletId,
            sourceApp: proposal.sourceApp,
            currency: proposal.currency,
            type: proposal.type,
          },
          wallets,
        )
      : null;
    const moved = isTrackedMovement(movement) ? movement : null;
    if (moved) {
      proposal = {
        ...proposal,
        type: 'transfer',
        walletId: moved.fromWalletId,
        transferToWalletId: moved.toWalletId,
        description: moved.label,
        aiReasoning: moved.reason,
      };
    } else if (movement) {
      proposal = { ...proposal, aiReasoning: movement.reason };
    }

    const sameCurrencyWalletIds = new Set(
      wallets.filter((w) => w.currency?.toUpperCase() === proposal.currency).map((w) => w.id),
    );
    const match = matchRoutine(
      {
        type: proposal.type,
        currency: proposal.currency,
        amountMinor: proposal.amountMinor,
        merchant: proposal.merchant,
        location: automatic ? (locationSnapshot ?? null) : null,
        sourceApp: automatic ? proposal.sourceApp : null,
      },
      history,
      new Set(categories.filter((c) => c.isActive).map((c) => c.id)),
      automatic && userId
        ? listAutoAddRules(userId).filter((rule) => sameCurrencyWalletIds.has(rule.walletId))
        : [],
    );
    proposal = {
      ...proposal,
      walletId: match.kind === 'rule' ? match.walletId : proposal.walletId,
      categoryId:
        proposal.categoryId ??
        match.categoryId ??
        guessCategory(captureClues(proposal), history, categories).prefill,
      merchant: proposal.merchant ?? (match.kind === 'rule' ? null : match.merchant),
    };

    const duplicate = await findProposalDuplicate(proposalId, proposal);
    if (duplicate) trace(logger, 'creator', 'duplicate', { kind: duplicate.kind });

    if (automatic && duplicate?.confidence === 'high') {
      try {
        const pairedInto = await pairCapture(toAbsorbedCapture({ ...proposal, id: proposalId }), duplicate);
        return { created: true, skipped: false, reason: 'Same payment', paired: true, pairedInto };
      } catch (e) {
        trace(logger, 'creator', 'pairing-failed', {
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }

    const repeated = automatic && isRepeatedAlert(alertKey(proposal));
    if (repeated) trace(logger, 'creator', 'repeated-alert');

    const addToLedger = async (
      kind: 'transfer' | 'routine',
      row: Omit<CreateTransaction, 'transactionDate' | 'metadata'>,
    ): Promise<RunExtractionResult> => {
      const { id: transactionId } = await createTransaction(
        {
          ...row,
          transactionDate: proposal.transactionDate ?? undefined,
          metadata: {
            ai_suggested: true,
            ai_confidence: proposal.aiConfidence ?? undefined,
            alert: captureAlert(proposal, proposalId),
          },
        },
        'notification',
        // The queue item's id, so a retry after a kill finds this row instead of adding another.
        // Items queued before intake used UUIDs cannot be row ids.
        { id: UUID.test(proposalId) ? proposalId : undefined },
      );
      trace(logger, 'creator', 'auto-added', { kind, transactionId });
      return { created: true, skipped: false, reason: `Added automatically (${kind})`, transactionId };
    };

    if (moved?.confidence === 'high' && !duplicate && !repeated && proposal.amountMinor) {
      return await addToLedger('transfer', {
        walletId: moved.fromWalletId!,
        amountMinor: proposal.amountMinor,
        type: 'transfer',
        transferToWalletId: moved.toWalletId,
        description: moved.label,
      });
    }

    const wallet = wallets.find((w) => w.id === proposal.walletId);
    if (
      automatic &&
      !duplicate &&
      !repeated &&
      match.kind !== 'proposal' &&
      proposal.amountMinor &&
      (proposal.type === 'income' || proposal.type === 'expense') &&
      wallet?.currency?.toUpperCase() === proposal.currency
    ) {
      return await addToLedger('routine', {
        walletId: wallet.id,
        amountMinor: proposal.amountMinor,
        type: proposal.type,
        categoryId: proposal.categoryId,
        description: proposal.description,
        merchant: proposal.merchant,
        ...autoAddedPlaceColumns(userId, proposal, locationSnapshot),
      });
    }

    await createProposedTransaction(proposal, proposalId);
    if (locationSnapshot) saveProposalLocationSnapshot(proposalId, locationSnapshot);
    trace(logger, 'creator', 'created', {
      proposalId,
      walletId: proposal.walletId,
      currency: proposal.currency,
      sourceType: proposal.sourceType,
    });
    return {
      created: true,
      skipped: false,
      reason: `Created from ${proposal.sourceType}`,
      proposalId,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    trace(logger, 'creator', 'error', { message });
    return {
      created: false,
      skipped: false,
      reason: 'Failed to create proposal',
    };
  }
}

/** Android's post time, which a redelivery repeats; the listener's own clock when it is missing. */
function postedAt(n: RawNotification): string {
  const posted = Number(n.time);
  return Number.isFinite(posted) && posted > 0 ? new Date(posted).toISOString() : n.receivedAt;
}

function capturedAtOf(item: ProcessingQueueItem): Date {
  const created = new Date(item.createdAt);
  const now = new Date();
  return Number.isNaN(created.getTime()) || created > now ? now : created;
}

export async function runExtraction(
  item: ProcessingQueueItem,
  options?: { trace?: TraceLogger },
): Promise<RunExtractionResult> {
  const logger = options?.trace;
  const client = getAiClient();

  // A retry after a kill: this item already wrote its row before the queue could record that.
  if (proposalExists(item.id)) {
    return { created: true, skipped: false, reason: 'Already captured', proposalId: item.id };
  }
  if (transactionExists(item.id)) {
    return { created: true, skipped: false, reason: 'Already captured', transactionId: item.id };
  }

  trace(logger, 'extraction', 'start', {
    type: item.type,
    id: item.id,
  });

  try {
    // The one in place when the user captured this; a change while the AI reads must not move it.
    const defaultWalletId = getDefaultWalletId();
    // Asked before the list is read: a pull landing in between then costs a retry, not the alert.
    const walletsPulled = walletsArePulled();
    const wallets = await getWallets();
    const context: AiWalletContext[] = wallets.map(toAiWalletContext);
    const capturedAt = capturedAtOf(item);

    const save = async (
      result: ExtractResult,
      source: Omit<ProposalSource, 'capturedAt'>,
      among: AiWalletContext[] = context,
    ): Promise<RunExtractionResult> => {
      if (result.status !== 'ok') {
        trace(logger, 'extractor', result.status, { reason: result.reason });
        return { created: false, skipped: result.status === 'skipped', reason: result.reason };
      }
      const { extraction } = result;
      trace(logger, 'extractor', 'ok', { amount: extraction.amount, type: extraction.type });
      const proposal = finalizeProposalWallet(
        proposalFromExtraction({ ...source, capturedAt }, extraction),
        among,
        defaultWalletId,
        {
          forceDefaultWallet: source.sourceType === 'image',
          // A bank alert's own currency stands only when it is a real code; "US$" leaves the wallet's.
          currencyFromWallet:
            source.sourceType !== 'notification' || knownCurrencyCode(extraction.currency) === null,
        },
      );
      return persistProposal(proposal, item.id, item.locationSnapshot, logger);
    };

    switch (item.type) {
      case 'text': {
        const result = await client.extractFromText({
          text: item.text,
          wallets: context,
          ...extractDateContext(capturedAt),
        });
        return await save(result, { sourceType: 'text', sourceText: item.text });
      }

      case 'image': {
        const { imageUri, userContext } = item;
        const result = await client.extractFromImage({
          imageUri,
          userContext,
          wallets: context,
          ...extractDateContext(capturedAt),
        });
        return await save(result, {
          sourceType: 'image',
          sourceText: userContext ?? null,
          sourceImageUri: imageUri,
        });
      }

      case 'notification': {
        const n = enrichNotificationForExtraction(item.notification);
        // Checked again here, at the last step before the wire: the queue outlives an app update.
        if (!passesNotificationTransactionPrefilter(item.notification)) {
          return { created: false, skipped: true, reason: 'Failed deterministic prefilter' };
        }

        const delivery = {
          sourceApp: n.packageName || n.app,
          notificationTitle: n.title,
          notificationBody: n.bigText || n.text || null,
          notificationReceivedAt: postedAt(n),
          notificationKey: item.notification.key ?? null,
        };
        const processed = findProcessedAlert(alertKey(delivery), item.id);
        if (processed) return processed;

        const { candidates, lockedWalletId } = resolveNotificationCandidates(
          resolveNotificationPackageName(n),
          wallets,
        );
        if (candidates.length === 0) {
          // Final only against a list fresh from Supabase: the link may be newer than the phone's copy.
          return walletsPulled
            ? { created: false, skipped: true, reason: 'No wallet linked to notification app' }
            : { created: false, skipped: false, reason: 'Wallet list not synced yet' };
        }

        const result = await client.extractFromNotification({ notification: n, wallets: candidates, lockedWalletId });
        return await save(result, { sourceType: 'notification', ...delivery }, candidates);
      }

      default:
        return { created: false, skipped: true, reason: 'Unknown item type' };
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    trace(logger, 'extraction', 'fatal-error', { message: msg });
    return {
      created: false,
      skipped: false,
      reason: `Extraction error: ${msg}`,
    };
  }
}
