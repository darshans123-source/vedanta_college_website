// Form-input attributes read from the same Zod request schemas the server
// enforces, so the page and the server can't disagree about a field's
// limits. This is a direct port of the space-sdk `actionFields` macro's
// `describeRequest` logic, run at runtime instead of build time.
//
// Usage (unchanged from before):
//   import { actionFields } from "./fields";
//   const FIELDS = actionFields();
//   <input {...FIELDS.saveUser.name} ... />

import type { InputHTMLAttributes } from "react";
import { requestSchemas } from "../../backend/src/schemas";

type FieldProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "name" | "required" | "minLength" | "maxLength" | "type" | "min" | "max" | "step"
>;

type ZodNode = {
  _zod?: {
    def?: { type?: string; innerType?: ZodNode; shape?: Record<string, ZodNode>; element?: ZodNode };
    bag?: {
      minimum?: number;
      maximum?: number;
      exclusiveMinimum?: number;
      exclusiveMaximum?: number;
      format?: string;
    };
  };
};

const WRAPPERS = new Set(["optional", "nullable", "default", "prefault", "readonly", "catch"]);
const INTEGER_FORMATS = new Set(["safeint", "int32", "uint32", "int64", "uint64"]);

function tightest(
  pick: (a: number, b: number) => number,
  inclusive: number | undefined,
  exclusive: number | undefined,
  integerStep: number,
): number | undefined {
  const bounds = [inclusive, exclusive === undefined ? undefined : exclusive + integerStep].filter(
    (b): b is number => b !== undefined && Number.isFinite(b) && Math.abs(b) < Number.MAX_SAFE_INTEGER,
  );
  return bounds.length === 0 ? undefined : bounds.reduce(pick);
}

function scalar(node: ZodNode, name: string, optional: boolean): FieldProps {
  const props: FieldProps = { name };
  const bag = node._zod?.bag;
  const defType = node._zod?.def?.type;
  if (defType === "string") {
    if (bag?.minimum !== undefined && bag.minimum > 0) {
      props.minLength = bag.minimum;
      if (!optional) props.required = true;
    }
    if (bag?.maximum !== undefined) props.maxLength = bag.maximum;
    if (bag?.format === "email" || bag?.format === "url") {
      props.type = bag.format;
      if (!optional) props.required = true;
    }
    return props;
  }
  if (defType === "number") {
    const integer = bag?.format !== undefined && INTEGER_FORMATS.has(bag.format);
    const step = integer ? 1 : 0;
    props.type = "number";
    props.step = integer ? 1 : "any";
    if (!optional) props.required = true;
    const min = tightest(Math.max, bag?.minimum, bag?.exclusiveMinimum, step);
    const max = tightest(Math.min, bag?.maximum, bag?.exclusiveMaximum, -step);
    if (min !== undefined) props.min = min;
    if (max !== undefined) props.max = max;
  }
  return props;
}

function describe(
  start: ZodNode,
  name: string,
  active: Set<ZodNode>,
  parentOptional = false,
): Record<string, FieldProps> | FieldProps {
  let node = start;
  let optional = parentOptional;
  while (
    node._zod?.def?.type !== undefined &&
    WRAPPERS.has(node._zod.def.type) &&
    node._zod.def.innerType !== undefined
  ) {
    if (node._zod.def.type !== "readonly" && node._zod.def.type !== "catch") {
      optional = true;
    }
    node = node._zod.def.innerType;
  }
  const def = node._zod?.def;
  if (def?.type === "object" && def.shape !== undefined) {
    if (active.has(node)) return {};
    active.add(node);
    const fields: Record<string, FieldProps> = {};
    for (const [field, child] of Object.entries(def.shape)) {
      fields[field] = describe(child, field, active, optional) as FieldProps;
    }
    active.delete(node);
    return fields;
  }
  if (def?.type === "array" && def.element !== undefined) {
    return describe(def.element, name, active, true);
  }
  return scalar(node, name, optional);
}

export type ActionFields = {
  [A in keyof typeof requestSchemas]: Record<string, FieldProps>;
};

/** Field attributes for every action's request schema. */
export function actionFields(): ActionFields {
  const out = {} as ActionFields;
  for (const [action, schema] of Object.entries(requestSchemas)) {
    (out as Record<string, unknown>)[action] = describe(
      schema as unknown as ZodNode,
      "",
      new Set(),
    );
  }
  return out;
}
