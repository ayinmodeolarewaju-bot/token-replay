export class ReplayError extends Error {
  status: number;
  samples?: { address: string; symbol: string; name: string }[];

  constructor(
    message: string,
    status: number,
    samples?: { address: string; symbol: string; name: string }[],
  ) {
    super(message);
    this.name = "ReplayError";
    this.status = status;
    this.samples = samples;
  }
}
