import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { vi } from 'vitest';
import { DataProfileModel } from '../../src/models/DataProfile.model';
import { DatasetModel } from '../../src/models/Dataset.model';
import { DatasetVersionModel } from '../../src/models/DatasetVersion.model';
import { ExecutionLogModel } from '../../src/models/ExecutionLog.model';
import { RecommendationModel } from '../../src/models/Recommendation.model';
import { UserModel } from '../../src/models/User.model';
import { WorkflowModel } from '../../src/models/Workflow.model';

type PlainRecord = Record<string, unknown>;

function matchesCondition(value: unknown, condition: unknown): boolean {
  if (condition instanceof RegExp) {
    return typeof value === 'string' && condition.test(value);
  }

  if (condition && typeof condition === 'object' && !(condition instanceof Date)) {
    if (condition instanceof mongoose.Types.ObjectId) {
      return String(value) === String(condition);
    }

    const ops = condition as Record<string, unknown>;
    if ('$gt' in ops) {
      const a = value instanceof Date ? value.getTime() : Number(value);
      const b = ops.$gt instanceof Date ? ops.$gt.getTime() : Number(ops.$gt);
      return Number.isFinite(a) && a > b;
    }
    if ('$ne' in ops) {
      return value !== ops.$ne;
    }
  }

  if (value instanceof mongoose.Types.ObjectId || condition instanceof mongoose.Types.ObjectId) {
    return String(value) === String(condition);
  }

  return value === condition;
}

function matchesFilter(doc: PlainRecord, filter: Record<string, unknown>): boolean {
  for (const [key, expected] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(expected)) {
      const anyMatch = expected.some((sub) =>
        matchesFilter(doc, sub as Record<string, unknown>),
      );
      if (!anyMatch) return false;
      continue;
    }

    if (!matchesCondition(doc[key], expected)) {
      return false;
    }
  }
  return true;
}

function buildQueryChain<T>(execute: () => Promise<T>) {
  const chain = {
    select: () => chain,
    lean: () => chain,
    sort: () => chain,
    skip: () => chain,
    limit: () => chain,
    then: <TResult1 = T, TResult2 = never>(
      onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) => execute().then(onfulfilled, onrejected),
  };
  return chain;
}

export function createInMemoryMongooseHarness() {
  const users = new Map<string, PlainRecord>();
  const datasets = new Map<string, PlainRecord>();

  function hydrateUser(raw: PlainRecord) {
    const doc = new UserModel(raw);
    doc.isNew = false;
    (doc as unknown as { save: () => Promise<typeof doc> }).save = async () => {
      const obj = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
      obj.updatedAt = new Date();
      users.set(String(obj._id), obj);
      doc.updatedAt = obj.updatedAt as Date;
      return doc;
    };
    return doc;
  }

  function hydrateDataset(raw: PlainRecord) {
    const doc = new DatasetModel(raw);
    doc.isNew = false;
    (doc as unknown as { save: () => Promise<typeof doc> }).save = async () => {
      const obj = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
      obj.updatedAt = new Date();
      datasets.set(String(obj._id), obj);
      doc.updatedAt = obj.updatedAt as Date;
      return doc;
    };
    return doc;
  }

  const spies = [
    vi.spyOn(UserModel, 'findOne').mockImplementation(((filter: Record<string, unknown>) =>
      buildQueryChain(async () => {
        for (const rec of users.values()) {
          if (matchesFilter(rec, filter)) return hydrateUser(rec);
        }
        return null;
      })) as never),

    vi.spyOn(UserModel, 'findById').mockImplementation(((id: unknown) =>
      buildQueryChain(async () => {
        const rec = users.get(String(id));
        return rec ? hydrateUser(rec) : null;
      })) as never),

    vi.spyOn(UserModel, 'create').mockImplementation((async (input: PlainRecord) => {
      const email = String(input.email ?? '').toLowerCase().trim();
      for (const existing of users.values()) {
        if (existing.email === email) {
          const dupErr = new Error('Duplicate key error') as Error & { code: number };
          dupErr.code = 11000;
          throw dupErr;
        }
      }
      const now = new Date();
      const doc = new UserModel({
        ...input,
        email,
        createdAt: now,
        updatedAt: now,
      });
      const raw = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
      raw.createdAt = now;
      raw.updatedAt = now;
      users.set(String(raw._id), raw);
      return hydrateUser(raw);
    }) as never),

    vi.spyOn(UserModel, 'updateOne').mockImplementation((async (
      filter: Record<string, unknown>,
      update: Record<string, unknown>,
    ) => {
      for (const [id, rec] of users.entries()) {
        if (matchesFilter(rec, filter)) {
          users.set(id, { ...rec, ...update, updatedAt: new Date() });
          return { modifiedCount: 1 };
        }
      }
      return { modifiedCount: 0 };
    }) as never),

    vi.spyOn(UserModel, 'deleteOne').mockImplementation((async (filter: Record<string, unknown>) => {
      for (const [id, rec] of users.entries()) {
        if (matchesFilter(rec, filter)) {
          users.delete(id);
          return { deletedCount: 1 };
        }
      }
      return { deletedCount: 0 };
    }) as never),

    vi.spyOn(UserModel, 'find').mockImplementation(((filter: Record<string, unknown> = {}) => {
      let skipCount = 0;
      let limitCount = Number.POSITIVE_INFINITY;
      const chain = {
        select: () => chain,
        sort: () => chain,
        skip: (n: number) => {
          skipCount = n;
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        then: <TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) => {
          const matched = Array.from(users.values())
            .filter((rec) => matchesFilter(rec, filter))
            .slice(skipCount, skipCount + limitCount)
            .map(hydrateUser);
          return Promise.resolve(matched).then(onfulfilled, onrejected);
        },
      };
      return chain;
    }) as never),

    vi.spyOn(UserModel, 'countDocuments').mockImplementation((async (
      filter: Record<string, unknown> = {},
    ) => {
      return Array.from(users.values()).filter((rec) => matchesFilter(rec, filter)).length;
    }) as never),

    vi.spyOn(DatasetModel, 'create').mockImplementation((async (input: PlainRecord) => {
      const now = new Date();
      const doc = new DatasetModel({
        ...input,
        createdAt: now,
        updatedAt: now,
      });
      const raw = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
      raw.createdAt = now;
      raw.updatedAt = now;
      datasets.set(String(raw._id), raw);
      return hydrateDataset(raw);
    }) as never),

    vi.spyOn(DatasetModel, 'findById').mockImplementation(((id: unknown) =>
      buildQueryChain(async () => {
        const rec = datasets.get(String(id));
        return rec ? hydrateDataset(rec) : null;
      })) as never),

    vi.spyOn(DatasetModel, 'find').mockImplementation(((filter: Record<string, unknown> = {}) => {
      let sortSpec: Record<string, 1 | -1> = { createdAt: -1 };
      let skipCount = 0;
      let limitCount = Number.POSITIVE_INFINITY;
      const chain = {
        select: () => chain,
        lean: () => chain,
        sort: (s: Record<string, 1 | -1>) => {
          sortSpec = s;
          return chain;
        },
        skip: (n: number) => {
          skipCount = n;
          return chain;
        },
        limit: (n: number) => {
          limitCount = n;
          return chain;
        },
        then: <TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) => {
          const [sortField, sortDir] = Object.entries(sortSpec)[0] ?? ['createdAt', -1];
          const matched = Array.from(datasets.values())
            .filter((rec) => matchesFilter(rec, filter))
            .sort((a, b) => {
              const va = a[sortField];
              const vb = b[sortField];
              const cmp =
                va instanceof Date && vb instanceof Date
                  ? va.getTime() - vb.getTime()
                  : String(va ?? '').localeCompare(String(vb ?? ''));
              return (sortDir === 1 ? 1 : -1) * cmp;
            })
            .slice(skipCount, skipCount + limitCount)
            .map(hydrateDataset);
          return Promise.resolve(matched).then(onfulfilled, onrejected);
        },
      };
      return chain;
    }) as never),

    vi.spyOn(DatasetModel, 'countDocuments').mockImplementation((async (
      filter: Record<string, unknown> = {},
    ) => {
      return Array.from(datasets.values()).filter((rec) => matchesFilter(rec, filter)).length;
    }) as never),

    vi.spyOn(DatasetModel, 'deleteOne').mockImplementation((async (filter: Record<string, unknown>) => {
      for (const [id, rec] of datasets.entries()) {
        if (matchesFilter(rec, filter)) {
          datasets.delete(id);
          return { deletedCount: 1 };
        }
      }
      return { deletedCount: 0 };
    }) as never),

    vi.spyOn(DatasetModel, 'deleteMany').mockImplementation((async (filter: Record<string, unknown>) => {
      let deletedCount = 0;
      for (const [id, rec] of datasets.entries()) {
        if (matchesFilter(rec, filter)) {
          datasets.delete(id);
          deletedCount += 1;
        }
      }
      return { deletedCount };
    }) as never),
  ];

  // Keep bcrypt reference active for type parity
  void bcrypt;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function mockExtraModel<T extends mongoose.Model<any>>(model: T) {
    const store = new Map<string, PlainRecord>();
    const hydrate = (raw: PlainRecord) => {
      const doc = new model(raw);
      doc.isNew = false;
      (doc as unknown as { save: () => Promise<typeof doc> }).save = async () => {
        const obj = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
        obj.updatedAt = new Date();
        store.set(String(obj._id), obj);
        return doc;
      };
      return doc;
    };
    const wrapList = (items: PlainRecord[]) => {
      let asLean = false;
      const chain = {
        select: () => chain,
        lean: () => {
          asLean = true;
          return chain;
        },
        sort: () => chain,
        skip: () => chain,
        limit: () => chain,
        then: <TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: unknown[]) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) => Promise.resolve(asLean ? items : items.map(hydrate)).then(onfulfilled, onrejected),
        catch: <TResult = never>(
          onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null,
        ) => Promise.resolve(asLean ? items : items.map(hydrate)).catch(onrejected),
      };
      return chain;
    };
    spies.push(
      vi.spyOn(model, 'create').mockImplementation((async (input: PlainRecord) => {
        const now = new Date();
        const doc = new model({ ...input, createdAt: now, updatedAt: now });
        const raw = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
        raw.createdAt = now;
        raw.updatedAt = now;
        store.set(String(raw._id), raw);
        return hydrate(raw);
      }) as never),
      vi.spyOn(model, 'insertMany').mockImplementation((async (inputs: PlainRecord[]) => {
        const out = [];
        for (const inp of inputs) {
          const now = new Date();
          const doc = new model({ ...inp, createdAt: now, updatedAt: now });
          const raw = doc.toObject({ getters: false, virtuals: false }) as PlainRecord;
          raw.createdAt = now;
          raw.updatedAt = now;
          store.set(String(raw._id), raw);
          out.push(hydrate(raw));
        }
        return out;
      }) as never),
      vi.spyOn(model, 'findOne').mockImplementation(((filter: Record<string, unknown> = {}) =>
        buildQueryChain(async () => {
          const all = Array.from(store.values()).filter((r) => matchesFilter(r, filter));
          const last = all[all.length - 1];
          return last ? hydrate(last) : null;
        })) as never),
      vi.spyOn(model, 'find').mockImplementation(((filter: Record<string, unknown> = {}) => {
        const matched = Array.from(store.values()).filter((r) => matchesFilter(r, filter)).reverse();
        return wrapList(matched);
      }) as never),
      vi.spyOn(model, 'findOneAndUpdate').mockImplementation(((filter: Record<string, unknown>, update: Record<string, unknown>) =>
        buildQueryChain(async () => {
          for (const [id, rec] of store.entries()) {
            if (matchesFilter(rec, filter)) {
              const next = { ...rec, ...update, updatedAt: new Date() };
              store.set(id, next);
              return hydrate(next);
            }
          }
          return null;
        })) as never),
      vi.spyOn(model, 'findOneAndDelete').mockImplementation(((filter: Record<string, unknown>) =>
        buildQueryChain(async () => {
          for (const [id, rec] of store.entries()) {
            if (matchesFilter(rec, filter)) {
              store.delete(id);
              return hydrate(rec);
            }
          }
          return null;
        })) as never),
      vi.spyOn(model, 'deleteMany').mockImplementation((async (filter: Record<string, unknown> = {}) => {
        let deletedCount = 0;
        for (const [id, rec] of store.entries()) {
          if (matchesFilter(rec, filter)) {
            store.delete(id);
            deletedCount += 1;
          }
        }
        return { deletedCount };
      }) as never),
      vi.spyOn(model, 'countDocuments').mockImplementation((async (filter: Record<string, unknown> = {}) => {
        return Array.from(store.values()).filter((r) => matchesFilter(r, filter)).length;
      }) as never),
    );
    return store;
  }

  const extraStores = [
    mockExtraModel(DataProfileModel),
    mockExtraModel(DatasetVersionModel),
    mockExtraModel(ExecutionLogModel),
    mockExtraModel(RecommendationModel),
    mockExtraModel(WorkflowModel),
  ];

  return {
    clear() {
      users.clear();
      datasets.clear();
      for (const s of extraStores) s.clear();
    },
    restore() {
      for (const spy of spies) {
        spy.mockRestore();
      }
    },
  };
}
