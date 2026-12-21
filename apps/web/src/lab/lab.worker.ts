/// <reference lib="webworker" />
import { handleLabRequest } from './compute';
import type { LabRequest } from './protocol';

self.onmessage = (e: MessageEvent<LabRequest>) => {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(handleLabRequest(e.data));
};
