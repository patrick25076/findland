// Wraps a real service: one log line per call, a timeout, and errors passed on (never a fake fallback).
export class ServiceError extends Error {
  constructor(
    public service: string,
    public method: string,
    cause: unknown,
  ) {
    super(`${service}.${method} failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
}

export function guard<T extends object>(service: string, impl: T, timeoutMs: number): T {
  return new Proxy(impl, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function") return value;
      return async (...args: unknown[]) => {
        const method = String(prop);
        const started = performance.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          const result = await Promise.race([
            value.apply(target, args),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(new Error(`timed out after ${timeoutMs}ms`)), timeoutMs);
            }),
          ]);
          console.log(`[service] ${service}.${method} ${Math.round(performance.now() - started)}ms ok`);
          return result;
        } catch (err) {
          const ms = Math.round(performance.now() - started);
          console.log(`[service] ${service}.${method} ${ms}ms error ${(err as Error).message}`);
          throw err instanceof ServiceError ? err : new ServiceError(service, method, err);
        } finally {
          clearTimeout(timer);
        }
      };
    },
  });
}

export function notBuilt(flag: string, task: string): never {
  throw new Error(`real service is not built yet (task ${task}); unset ${flag}`);
}
