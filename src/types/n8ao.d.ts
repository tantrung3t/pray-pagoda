// Minimal typings for the parts of n8ao used directly (the package ships no declarations).
declare module 'n8ao' {
  export class N8AOPostPass {
    configuration: Record<string, unknown> & { gammaCorrection: boolean }
    render(...args: unknown[]): void
  }
}
