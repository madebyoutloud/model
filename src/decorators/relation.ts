import type { ModelClass } from '../model.js'
import type { OptionalTypedDecorator } from '../types.js'

/**
 * The related model, or a one-item tuple of it for an array of related models: `() => Model` or `() => [Model]`.
 */
export type RelationTarget = ModelClass | readonly [ModelClass]

// An array property may also be typed `| null`, as generated API types often are. Data maps `null` to `[]`.
type RelationValue<Target extends RelationTarget> = Target extends readonly [infer M extends ModelClass]
  ? InstanceType<M>[] | null
  : Target extends ModelClass
    ? InstanceType<Target> | null
    : never

export type RelationDecorator = <Target extends RelationTarget>(
  model: () => Target,
) => OptionalTypedDecorator<RelationValue<Target>>

/**
 * Creates the related model whenever the property is filled, or with `() => [Model]` an array of them.
 * `null` and `undefined` become `null`, or an empty array for an array.
 */
export const relation: RelationDecorator = (target) => {
  // The thunk is resolved lazily: a model can relate to itself or to a model declared later in the file.
  const resolve = () => {
    const value = target()
    return Array.isArray(value)
      ? { model: (value as readonly [ModelClass])[0], many: true }
      : { model: value as ModelClass, many: false }
  }

  return function decorateAsRelation(prototype, property: string) {
    const Model = prototype.constructor as ModelClass
    Model.$boot()
    Model.$addRelation(property, {
      get type() {
        return resolve().many ? 'hasMany' : 'hasOne'
      },
      relatedModel: () => resolve().model,
      map: (value) => {
        const { model, many } = resolve()
        return many ? model.fromArray(value) : model.fromJSON(value)
      },
    })
  }
}

/**
 * @deprecated Use `@relation(() => Model)`.
 */
export function hasOne<RelatedModel extends ModelClass>(model: () => RelatedModel) {
  return relation(model)
}

/**
 * @deprecated Use `@relation(() => [Model])`.
 */
export function hasMany<RelatedModel extends ModelClass>(model: () => RelatedModel) {
  return relation(() => [model()] as const)
}
