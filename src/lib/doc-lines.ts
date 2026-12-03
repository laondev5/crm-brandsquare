/**
 * The words about a machine that travel with each pricing line.
 *
 * Every document editor renders them in the same order, so the columns line up
 * by index with `item_description`. They live here because a quotation, an
 * invoice and a receipt all read the identical set -- and a field added to one
 * of the three silently belongs to all three.
 */
export interface MachineLines {
  machine_description: string[];
  suitable_for: string[];
  included: string[];
  specs: string[];
  breakdown_url: string[];
  product_video_url: string[];
}

export function machineLines(form: FormData): MachineLines {
  const col = (name: string) => form.getAll(name).map((v) => String(v ?? "").trim());
  return {
    machine_description: col("item_machine_description"),
    suitable_for: col("item_suitable_for"),
    included: col("item_included"),
    specs: col("item_specs"),
    breakdown_url: col("item_breakdown_url"),
    product_video_url: col("item_product_video_url"),
  };
}

/** One machine block, the way it is saved on a document line. */
export interface MachineBlock {
  machine_description: string;
  suitable_for: string;
  included: string;
  specs: string;
  breakdown_url: string;
  product_video_url: string;
}

/** The block for line `i`, empty where the editor left a gap. */
export function machineBlock(lines: MachineLines, i: number): MachineBlock {
  return {
    machine_description: lines.machine_description[i] ?? "",
    suitable_for: lines.suitable_for[i] ?? "",
    included: lines.included[i] ?? "",
    specs: lines.specs[i] ?? "",
    breakdown_url: lines.breakdown_url[i] ?? "",
    product_video_url: lines.product_video_url[i] ?? "",
  };
}
