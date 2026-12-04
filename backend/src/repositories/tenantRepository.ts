import mongoose, { ClientSession, FilterQuery, Model, SortOrder, UpdateQuery } from 'mongoose';

export interface TenantScopedDoc {
  _id: string;
  shopId: string;
}

export interface PaginationInput {
  page?: number;
  limit?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Shared tenant-scoped repository enforcing mandatory `shopId` filtering on every query and mutation.
 */
export class TenantRepository<T extends TenantScopedDoc> {
  constructor(private readonly model: Model<T>) {}

  private scopeFilter(shopId: string, filter: FilterQuery<T> = {}): FilterQuery<T> {
    if (!shopId) {
      throw new Error('TenantRepository: shopId is required');
    }
    return { ...filter, shopId } as FilterQuery<T>;
  }

  async findById(shopId: string, id: string, session?: ClientSession): Promise<T | null> {
    const query = this.model.findOne(this.scopeFilter(shopId, { _id: id } as FilterQuery<T>));
    if (session) query.session(session);
    return query.exec() as Promise<T | null>;
  }

  async findOne(
    shopId: string,
    filter: FilterQuery<T>,
    session?: ClientSession
  ): Promise<T | null> {
    const query = this.model.findOne(this.scopeFilter(shopId, filter));
    if (session) query.session(session);
    return query.exec() as Promise<T | null>;
  }

  async findMany(
    shopId: string,
    filter: FilterQuery<T> = {},
    sort: Record<string, SortOrder> = { _id: 1 },
    session?: ClientSession
  ): Promise<T[]> {
    const query = this.model.find(this.scopeFilter(shopId, filter)).sort(sort);
    if (session) query.session(session);
    return query.exec() as Promise<T[]>;
  }

  async findPaginated(
    shopId: string,
    filter: FilterQuery<T> = {},
    sort: Record<string, SortOrder> = { createdAt: -1 },
    pagination: PaginationInput = {}
  ): Promise<PaginatedResult<T>> {
    const page = Math.max(1, pagination.page ?? 1);
    const limit = Math.min(200, Math.max(1, pagination.limit ?? 50));
    const scoped = this.scopeFilter(shopId, filter);
    const [items, total] = await Promise.all([
      this.model
        .find(scoped)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.model.countDocuments(scoped).exec(),
    ]);
    return { items: items as T[], total, page, limit };
  }

  async count(shopId: string, filter: FilterQuery<T> = {}, session?: ClientSession): Promise<number> {
    const query = this.model.countDocuments(this.scopeFilter(shopId, filter));
    if (session) query.session(session);
    return query.exec();
  }

  async create(shopId: string, doc: Omit<T, 'shopId'>, session?: ClientSession): Promise<T> {
    const payload = { ...doc, shopId } as T;
    if (session) {
      const [created] = await this.model.create([payload], { session });
      return created as unknown as T;
    }
    const created = await this.model.create(payload);
    return created as unknown as T;
  }

  async updateById(
    shopId: string,
    id: string,
    update: UpdateQuery<T>,
    session?: ClientSession
  ): Promise<T | null> {
    return this.model
      .findOneAndUpdate(
        this.scopeFilter(shopId, { _id: id } as FilterQuery<T>),
        update,
        { new: true, runValidators: true, session }
      )
      .exec() as Promise<T | null>;
  }

  async updateOne(
    shopId: string,
    filter: FilterQuery<T>,
    update: UpdateQuery<T>,
    session?: ClientSession
  ): Promise<T | null> {
    return this.model
      .findOneAndUpdate(
        this.scopeFilter(shopId, filter),
        update,
        { new: true, runValidators: true, session }
      )
      .exec() as Promise<T | null>;
  }

  get rawModel(): Model<T> {
    return this.model;
  }
}

export function createTenantRepo<T extends TenantScopedDoc>(
  model: mongoose.Model<T>
): TenantRepository<T> {
  return new TenantRepository<T>(model);
}
