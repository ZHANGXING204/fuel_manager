/** 填写项目类型 */
export type InputType = 'numeric' | 'radio' | 'checkbox' | 'photo' | 'multi_photo';

/** 具体动作/填写项配置 */
export interface StepConfig {
  step_id: number;
  input_type: InputType;
  title: string;           // 人读标题
  instruction?: string;    // 人读说明
  fields_config?: {
    unit?: string;         // 数值单位
    options?: string[];    // 选择项列表
    min_count?: number;    // 最小数量（如照片张数）
    isGalleryPhotoAllowed?: boolean; // 是否允许从相册选择照片（默认 false）
  };
}

/** 换油操作节点 */
export interface ChangeoverNode {
  operation_id: number;
  time_progress: {
    min: number | null;    // 进度下限 (ratio)
    max: number | null;    // 进度上限 (ratio)
  };
  node_name: string;       // 人读节点名
  kpi_params: string;      // 人读KPI描述
  steps: StepConfig[];     // 动作列表
}