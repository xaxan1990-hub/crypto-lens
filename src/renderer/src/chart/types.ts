export interface ActiveIndicator {
  id: string
  name: string
  calcParams: number[]
  pane: 'candle' | 'separate'
}

export type DrawingTool =
  | 'none'
  | 'segment'
  | 'horizontalStraightLine'
  | 'horizontalRayLine'
  | 'rayLine'
  | 'priceChannelLine'
  | 'fibonacciLine'
  | 'rect'
  | 'brush'
  | 'note'
