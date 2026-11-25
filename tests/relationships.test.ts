import { describe, expect, expectTypeOf, it } from 'vitest'
import { Model, hasMany, hasOne, relation } from '../src/index.js'

class A extends Model {
  declare a: string
}

class Collection<T> extends Array<T> {
  custom() {
    return true
  }
}

class B extends Model {
  declare b: string

  @relation(() => A)
  declare a: A

  @relation(() => A)
  declare optionalA?: A | null

  @relation(() => [A])
  declare list: A[]

  @relation(() => [A])
  collection = new Collection<A>()

  @Model.relation(() => A)
  declare viaModel: A | null
}

class Legacy extends Model {
  @hasOne(() => A)
  declare a: A | null

  @hasMany(() => A)
  declare list: A[]
}

describe('Related', () => {
  it('can map related object', () => {
    const a = A.create({
      a: 'a',
    })

    const b1 = B.create({
      b: 'b',
      a: {
        a: 'a',
      },
    })

    expect(b1.a).toBeInstanceOf(A)
    expect(b1.optionalA).toBeUndefined()
    expect(b1.a).not.toBe(a)
  })

  it('reuses existing mapping', () => {
    const a = A.create({
      a: 'a',
    })

    const b1 = B.create({
      b: 'b',
      a,
    })

    expect(b1.a).toBeInstanceOf(A)
    expect(b1.a).toBe(a)
  })

  it('can map array', () => {
    const a = A.create({ a: 'a' })
    const b1 = B.create({ b: 'b', list: [{ a: 'a' }] })
    const b2 = B.create({ b: 'b', list: [a] })

    expect(b1.list).toBeInstanceOf(Array)
    expect(b1.list.length).toBe(1)
    expect(b1.list.at(0)).toBeInstanceOf(A)
    expect(b1.list.at(0)).not.toBe(a)

    expect(b2.list.at(0)).toBe(a)
  })

  it('maps null and undefined', () => {
    const b = B.fromJSON({ a: null, optionalA: undefined, list: null, viaModel: null })

    expect(b.a).toBeNull()
    expect(b.optionalA).toBeNull()
    expect(b.list).toEqual([])
    expect(b.viaModel).toBeNull()
  })

  it('keeps custom collection on null', () => {
    const b = B.create({ collection: [{ a: 'a' }] })

    b.merge({ collection: null } as any)
    expect(b.collection).toBeInstanceOf(Collection)
    expect(b.collection.length).toBe(0)
  })

  it('can map to custom collection', () => {
    const a = A.create({ a: 'a' })
    const b1 = B.create({ b: 'b', collection: [{ a: 'a' }] })
    const b2 = B.create({ b: 'b', collection: [a] })

    expect(b1.collection).toBeInstanceOf(Collection)
    expect(b1.collection.at(0)).toBeInstanceOf(A)
    expect(b2.collection).toBeInstanceOf(Collection)
    expect(b2.collection.at(0)).toBe(a)

    b1.merge({ collection: [] })
    expect(b1.collection).toBeInstanceOf(Collection)
    expect(b1.collection.custom()).toBe(true)
  })

  it('serializes relations', () => {
    const b = B.fromJSON({ b: 'b', a: { a: 'a' }, list: [{ a: 'a' }] })

    expect(B.fromJSON(JSON.parse(JSON.stringify(b)))).toEqual(b)
  })

  it('supports deprecated hasOne and hasMany', () => {
    const legacy = Legacy.fromJSON({ a: { a: 'a' }, list: [{ a: 'a' }] })

    expect(legacy.a).toBeInstanceOf(A)
    expect(legacy.list.at(0)).toBeInstanceOf(A)
    expect(Legacy.fromJSON({ a: null, list: null })).toMatchObject({ a: null, list: [] })
  })
})

class Tree extends Model {
  declare name: string

  @relation(() => [A])
  declare items: A[]

  @relation(() => [A])
  collection = new Collection<A>()

  @relation(() => Tree)
  declare parent: Tree | null

  @relation(() => [Tree])
  declare children: Tree[]
}

// An array relation that the data may leave out or send as null.
class Nullable extends Model {
  @relation(() => [A])
  declare optional?: A[]

  @relation(() => [A])
  declare orUndefined: A[] | undefined

  @relation(() => [A])
  declare orNull: A[] | null

  @relation(() => [A])
  declare optionalOrNull?: A[] | null
}

class C extends Model {
  declare c: string
}

// Compile-time checks: a relation whose cardinality or model doesn't match the property fails typecheck.
export class Mismatched extends Model {
  // @ts-expect-error an array property needs `() => [A]`
  @relation(() => A)
  declare forgotArray: A[]

  // @ts-expect-error a nullable array property needs `() => [A]` too
  @relation(() => A)
  declare forgotArrayOrNull: A[] | null

  // @ts-expect-error `() => [A]` needs an array property
  @relation(() => [A])
  declare single: A | null

  // @ts-expect-error the `many` option is removed, use `() => [A]`
  @relation(() => A, { many: true })
  declare removedMany: A[]

  // @ts-expect-error the property holds another model
  @relation(() => [A])
  declare otherModel: C[]
}

describe('Related with () => [Model], optional or nullable', () => {
  it('leaves a property the data leaves out undefined', () => {
    const model = Nullable.fromJSON({})

    expect(model.optional).toBeUndefined()
    expect(model.orUndefined).toBeUndefined()
    expect(model.orNull).toBeUndefined()
    expect(model.optionalOrNull).toBeUndefined()
  })

  it('maps null and undefined to an empty array', () => {
    const model = Nullable.fromJSON({ optional: undefined, orUndefined: null, orNull: null, optionalOrNull: null })

    expect(model.optional).toEqual([])
    expect(model.orUndefined).toEqual([])
    expect(model.orNull).toEqual([])
    expect(model.optionalOrNull).toEqual([])
  })

  it('maps an array', () => {
    const model = Nullable.fromJSON({ optional: [{ a: 'a' }], orNull: [{ a: 'a' }] })

    expect(model.optional?.at(0)).toBeInstanceOf(A)
    expect(model.orNull?.at(0)).toBeInstanceOf(A)
  })

  it('clears a filled array when merging null', () => {
    const model = Nullable.fromJSON({ orNull: [{ a: 'a' }] })
    const list = model.orNull

    model.merge({ orNull: null })
    expect(model.orNull).toEqual([])
    expect(model.orNull).toBe(list)
  })

  it('keeps the declared types', () => {
    expectTypeOf<Nullable['optional']>().toEqualTypeOf<A[] | undefined>()
    expectTypeOf<Nullable['orNull']>().toEqualTypeOf<A[] | null>()
    expectTypeOf<Nullable['optionalOrNull']>().toEqualTypeOf<A[] | null | undefined>()
  })
})

describe('Related with () => [Model]', () => {
  it('maps an array', () => {
    const a = A.create({ a: 'a' })
    const tree = Tree.fromJSON({ items: [{ a: 'a' }, a] })

    expect(tree.items).toHaveLength(2)
    expect(tree.items.at(0)).toBeInstanceOf(A)
    expect(tree.items.at(1)).toBe(a)
  })

  it('maps null and undefined to an empty array', () => {
    expect(Tree.fromJSON({ items: null }).items).toEqual([])
    expect(Tree.fromJSON({ items: undefined }).items).toEqual([])
  })

  it('keeps a custom collection', () => {
    const tree = Tree.create({ collection: [{ a: 'a' }] })

    expect(tree.collection).toBeInstanceOf(Collection)
    expect(tree.collection.at(0)).toBeInstanceOf(A)
  })

  it('relates a model to itself', () => {
    const tree = Tree.fromJSON({ name: 'root', parent: { name: 'up' }, children: [{ name: 'leaf', children: [] }] })

    expect(tree.parent).toBeInstanceOf(Tree)
    expect(tree.children.at(0)).toBeInstanceOf(Tree)
    expect(tree.children.at(0)?.children).toEqual([])
  })

  it('describes the relation', () => {
    expect(Tree.$relations.get('items')).toMatchObject({ type: 'hasMany' })
    expect(Tree.$relations.get('parent')).toMatchObject({ type: 'hasOne' })
    expect(Tree.$relations.get('items')!.relatedModel()).toBe(A)
    expect(B.$relations.get('list')).toMatchObject({ type: 'hasMany' })
  })

  it('serializes', () => {
    const tree = Tree.fromJSON({ name: 'root', items: [{ a: 'a' }], children: [{ name: 'leaf' }] })

    expect(JSON.parse(JSON.stringify(tree))).toMatchObject({ items: [{ a: 'a' }], children: [{ name: 'leaf' }] })
  })
})
