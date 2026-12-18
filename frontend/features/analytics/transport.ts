export type AnalyticsTransport = {
  capture: (event: string, props: Record<string, unknown>) => void;
  screen: (name: string) => void;
  identify: (id: string, props: Record<string, unknown>) => void;
  reset: () => void;
  optOut: () => void;
  optIn: () => void;
};
export function createTransport(_key: string, _host: string): AnalyticsTransport | null { return null; }
