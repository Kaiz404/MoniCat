'use client';

import { DEBT_SIDES, DEBT_STATUS_CHOICES } from '@repo/core';
import { FilterChip } from '@/components/activity/filters';
import { useQueryParams } from '@/components/ledger/use-query-param';
import { Page } from '@/components/shell/page';
import { Block } from '@/components/states/skeleton';
import { readChoices, SIDE_LABEL, STATUS_LABEL, tickedLabel } from '@/lib/debts-view';
import { NetEnd, RecordButton, RecordCard, RecordsColumns } from './debts-parts';

const ROWS = [112, 84, 128, 96, 104];
const ignore = () => {};

export function DebtsBlocks() {
  const [params, setParams] = useQueryParams();
  const record = () => setParams({ record: 'debt', person: null }, 'push');
  const sides = readChoices(params.get('side'), DEBT_SIDES);
  const statuses = readChoices(params.get('status'), DEBT_STATUS_CHOICES);
  return (
    <Page
      title="Debts"
      phone="tab"
      actions={<RecordButton className=" record-btn" onRecord={record} />}
    >
      <div className="ledger" data-screen="debts" aria-busy="true">
        <div className="ledger-main">
          <section className="card net-strip" aria-label="Where you stand">
            <div className="net-words" data-block="net-words">
              <span className="net-label">
                <Block w={110} h={14} tone="field" />
              </span>
              <span className="num net-amount">
                <Block w={200} h={32} tone="field" />
              </span>
            </div>
            <div className="net-split">
              <div className="net-bar" aria-hidden="true" data-block="net-bar">
                <Block h={10} tone="field" grow />
              </div>
              <div className="net-ends" data-block="net-ends">
                {DEBT_SIDES.map((side) => (
                  <NetEnd key={side} side={side}>
                    <Block w={96} h={20} tone="field" />
                  </NetEnd>
                ))}
              </div>
            </div>
          </section>
          <RecordCard onRecord={record} />
          <section className="card people-card" aria-label="Records">
            <div className="card-head people-head">
              <h2 className="card-title">Records</h2>
              <div className="people-filters" role="group" aria-label="Filters">
                <FilterChip label="Show" value={tickedLabel(sides, SIDE_LABEL, 'Everyone')} changed={sides.length > 0} open={false} onOpen={ignore}>
                  {null}
                </FilterChip>
                <FilterChip label="Status" value={tickedLabel(statuses, STATUS_LABEL, 'All')} changed={statuses.length > 0} open={false} onOpen={ignore}>
                  {null}
                </FilterChip>
              </div>
            </div>
            <div className="people-body">
              <div role="grid" aria-label="Debts">
                <RecordsColumns />
                {ROWS.map((width, index) => (
                  <div key={index} className="grid-row people-row" role="row" data-block="people-row">
                    <span role="rowheader" className="row-name">
                      <Block shape="box" w={40} h={40} />
                      <span className="row-text">
                        <b>
                          <Block w={width} h={15} />
                        </b>
                        <span>
                          <Block w={width + 40} h={12} />
                        </span>
                      </span>
                    </span>
                    <span role="gridcell" className="due-cell" data-col="due">
                      <span className="row-text">
                        <b className="due-date">
                          <Block w={56} h={13} />
                        </b>
                        <span>
                          <Block w={72} h={12} />
                        </span>
                      </span>
                    </span>
                    <span role="gridcell" className="num amount-cell" data-col="owes-you">
                      {index % 2 === 0 && <Block w={72} h={15} />}
                    </span>
                    <span role="gridcell" className="num amount-cell" data-col="you-owe">
                      {index % 2 === 1 && <Block w={72} h={15} />}
                    </span>
                    <span className="phone-amount num" data-only="phone">
                      <span>
                        <Block w={72} h={15} />
                      </span>
                      <span className="meta">
                        <Block w={52} h={12} />
                      </span>
                    </span>
                    <span />
                  </div>
                ))}
                <div className="grid-total people-row" role="row" data-block="people-total">
                  <b className="open-label">
                    <Block w={64} h={15} />
                  </b>
                  <span data-col="due" />
                  <span className="num" data-col="owes-you">
                    <Block w={80} h={15} />
                  </span>
                  <span className="num" data-col="you-owe">
                    <Block w={80} h={15} />
                  </span>
                  <span />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </Page>
  );
}
