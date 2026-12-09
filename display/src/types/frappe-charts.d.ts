// Minimal typings for frappe-charts, which ships no declarations of its own.
declare module "frappe-charts" {
  export interface ChartDataset {
    name: string;
    values: (number | null)[];
  }

  export interface ChartData {
    labels: string[];
    datasets: ChartDataset[];
  }

  export interface ChartOptions {
    data: ChartData;
    type?: "bar" | "line" | "area" | "pie" | "scatter" | "percentage";
    title?: string;
    height?: number;
    colors?: string[];
    axisOptions?: { xIsSeries?: boolean; [key: string]: unknown };
    barOptions?: { horizontal?: boolean; stacked?: boolean; [key: string]: unknown };
    lineOptions?: { dotSize?: number; regionFill?: number; [key: string]: unknown };
    // The library accepts several more option groups; keep them open.
    [key: string]: unknown;
  }

  export class Chart {
    constructor(element: HTMLElement, options: ChartOptions);
    update(data: ChartData): void;
    destroy(): void;
  }
}
