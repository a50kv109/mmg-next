import type { NumericalStatus } from './uncertainty.js';

export type Dual2Status =
  | 'OK'
  | 'SINGULAR_DERIVATIVE'
  | 'OUT_OF_DOMAIN'
  | 'OVERFLOW';

export type Dual2Flag =
  | 'DIVISION_BY_ZERO'
  | 'SQRT_AT_ZERO_BOUNDARY'
  | 'SQRT_NEGATIVE_INPUT'
  | 'LOG_NON_POSITIVE_INPUT'
  | 'TAN_POLE'
  | 'POW_ZERO_SINGULAR_DERIVATIVE'
  | 'POW_NEGATIVE_NON_INTEGER'
  | 'COMPONENT_OVERFLOW'
  | 'NON_FINITE_INPUT';

export interface Dual2Values {
  readonly val: number;
  readonly du: number;
  readonly dv: number;
  readonly duu: number;
  readonly duv: number;
  readonly dvv: number;
}

export interface Dual2 {
  readonly status: Dual2Status;
  readonly values: Dual2Values | null;
  readonly flags: readonly Dual2Flag[];
}

export interface Vec3Dual2Result {
  readonly ok: boolean;
  readonly status: NumericalStatus;
  readonly x: Dual2;
  readonly y: Dual2;
  readonly z: Dual2;
  readonly flags: readonly Dual2Flag[];
}
