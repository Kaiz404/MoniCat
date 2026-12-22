import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';

export const QUEUE_TASK = 'moni-queue-retry';
/** WorkManager's floor. It also waits for a network, so a capture missed offline goes once back online. */
const INTERVAL_MINUTES = 15;

/**
 * Defined at startup in every runtime, headless included, so WorkManager finds the task when it wakes
 * the app. Takes the processor as a function so index.js loads it only when the task runs.
 */
export function defineQueueTask(processQueue: () => Promise<void>) {
  TaskManager.defineTask(QUEUE_TASK, async () => {
    await processQueue();
    return BackgroundTask.BackgroundTaskResult.Success;
  });
}

/** Every launch registers. A task already registered only takes the options again; its wait stands. */
export async function registerQueueTask(): Promise<void> {
  await BackgroundTask.registerTaskAsync(QUEUE_TASK, { minimumInterval: INTERVAL_MINUTES });
}
