import { SchemaOptions } from 'mongoose';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function baseSchemaOptions<T = any>(extra?: Partial<SchemaOptions<T>>): SchemaOptions<T> {
  return {
    versionKey: false,
    toJSON: {
      virtuals: true,
      transform: (_doc: unknown, ret: Record<string, unknown>) => {
        if (ret._id !== undefined && ret.id === undefined) {
          ret.id = String(ret._id);
        }
        delete ret._id;
        delete ret.passwordHash;
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      transform: (_doc: unknown, ret: Record<string, unknown>) => {
        if (ret._id !== undefined && ret.id === undefined) {
          ret.id = String(ret._id);
        }
        delete ret._id;
        return ret;
      },
    },
    ...extra,
  } as SchemaOptions<T>;
}
