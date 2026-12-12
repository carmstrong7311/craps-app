import { handleLabRequest } from './compute';
import type { LabRequest, LabResponse } from './protocol';

type Pending = { resolve: (r: LabResponse) => void };
type Req = LabRequest extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;

/** Runs simulations in a Web Worker so the UI never blocks. */
class LabClient {
  private worker: Worker | null = null;
  private seq = 0;
  private pending = new Map<number, Pending>();

  private ensure(): Worker | null {
    if (this.worker || typeof Worker === 'undefined') return this.worker;
    try {
      this.worker = new Worker(new URL('./lab.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<LabResponse>) => {
        const p = this.pending.get(e.data.id);
        this.pending.delete(e.data.id);
        p?.resolve(e.data);
      };
    } catch {
      this.worker = null;
    }
    return this.worker;
  }

  run(req: Req): Promise<LabResponse> {
    const id = ++this.seq;
    const full = { ...req, id } as LabRequest;
    const w = this.ensure();
    if (!w) return Promise.resolve(handleLabRequest(full));
    return new Promise((resolve) => {
      this.pending.set(id, { resolve });
      w.postMessage(full);
    });
  }
}

export const labClient = new LabClient();
