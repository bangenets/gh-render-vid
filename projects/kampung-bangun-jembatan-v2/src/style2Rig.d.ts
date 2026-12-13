// Deklarasi longgar untuk style2Rig.js (dari template lineless-3d-video, MIT).
export const EX: Record<string, Record<string, unknown>>;
export const KIT: Record<string, Record<string, unknown>>;
export const COAT: Record<string, Record<string, string>>;
export function setStyle2Accent(base: string, shade?: string): void;
export function setStyle2Words(arr: [number, number, number][]): void;
export function speechOpen(t?: number): number;
export function act(t: number, beats: unknown[], defaultDur?: number): Record<string, unknown>;
export function perform(t: number, beats: unknown[], o?: Record<string, unknown>): Record<string, unknown>;
export const V: Record<string, (...args: unknown[]) => unknown[]>;
export function standing(x: number, y: number, s: number, o?: Record<string, unknown>, flip?: boolean): unknown;
export function standingHug(x: number, y: number, s: number, t: number, kitA: string, kitB: string): void;
export function mounted(x: number, y: number, s: number, o?: Record<string, unknown>, flip?: boolean): unknown;
export function withStyle2Context(ctx: CanvasRenderingContext2D, t: number, tint: [string, number] | null, fn: () => void): void;
