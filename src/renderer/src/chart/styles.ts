import type { ThemeName } from '@shared/types'

export function getChartStyles(theme: ThemeName): Record<string, unknown> {
  const dark = theme === 'dark'
  const colors = dark
    ? {
        grid: '#19212d',
        text: '#8b98ab',
        textStrong: '#dbe4f0',
        axis: '#1d2735',
        crosshair: '#66758b',
        crosshairText: '#f8fafc',
        crosshairBg: '#283447',
        up: '#16c784',
        down: '#ea3943',
        neutral: '#8b98ab',
        overlay: '#f5b83d'
      }
    : {
        grid: '#e8edf4',
        text: '#64748b',
        textStrong: '#1e293b',
        axis: '#d7dee9',
        crosshair: '#94a3b8',
        crosshairText: '#ffffff',
        crosshairBg: '#334155',
        up: '#0ea371',
        down: '#dc2626',
        neutral: '#94a3b8',
        overlay: '#d97706'
      }

  return {
    grid: {
      show: true,
      horizontal: {
        show: true,
        size: 1,
        color: colors.grid,
        style: 'solid'
      },
      vertical: {
        show: true,
        size: 1,
        color: colors.grid,
        style: 'solid'
      }
    },
    candle: {
      type: 'candle_solid',
      bar: {
        compareRule: 'current_open',
        upColor: colors.up,
        downColor: colors.down,
        noChangeColor: colors.neutral,
        upBorderColor: colors.up,
        downBorderColor: colors.down,
        noChangeBorderColor: colors.neutral,
        upWickColor: colors.up,
        downWickColor: colors.down,
        noChangeWickColor: colors.neutral
      },
      priceMark: {
        show: true,
        high: {
          show: false,
          color: colors.text
        },
        low: {
          show: false,
          color: colors.text
        },
        last: {
          show: true,
          compareRule: 'current_open',
          upColor: colors.up,
          downColor: colors.down,
          noChangeColor: colors.neutral,
          line: {
            show: true,
            style: 'dashed',
            dashedValue: [4, 4],
            size: 1
          },
          text: {
            show: true,
            style: 'fill',
            color: dark ? '#04120c' : '#ffffff',
            size: 12,
            family: 'Segoe UI, Inter, sans-serif',
            weight: '600',
            paddingLeft: 5,
            paddingTop: 3,
            paddingRight: 5,
            paddingBottom: 3,
            borderRadius: 3
          }
        }
      },
      tooltip: {
        offsetLeft: 12,
        offsetTop: 10,
        offsetRight: 12,
        offsetBottom: 10,
        showRule: 'always',
        showType: 'standard',
        title: {
          show: true,
          size: 12,
          family: 'Segoe UI, Inter, sans-serif',
          weight: '600',
          color: colors.textStrong,
          marginLeft: 8,
          marginTop: 4,
          marginRight: 8,
          marginBottom: 2,
          template: '{ticker} · {period}'
        },
        legend: {
          size: 12,
          family: 'Segoe UI, Inter, sans-serif',
          weight: 'normal',
          color: colors.text,
          marginLeft: 8,
          marginTop: 2,
          marginRight: 8,
          marginBottom: 4,
          defaultValue: '—',
          template: [
            { title: 'Время: ', value: '{time}' },
            { title: 'Откр: ', value: '{open}' },
            { title: 'Макс: ', value: '{high}' },
            { title: 'Мин: ', value: '{low}' },
            { title: 'Закр: ', value: '{close}' },
            { title: 'Объём: ', value: '{volume}' }
          ]
        }
      }
    },
    indicator: {
      ohlc: {
        compareRule: 'current_open',
        upColor: colors.up,
        downColor: colors.down,
        noChangeColor: colors.neutral
      },
      bars: [
        {
          style: 'fill',
          borderStyle: 'solid',
          borderSize: 1,
          upColor: colors.up,
          downColor: colors.down,
          noChangeColor: colors.neutral
        }
      ],
      lines: [
        { style: 'solid', smooth: false, size: 1, color: '#f5b83d' },
        { style: 'solid', smooth: false, size: 1, color: '#38bdf8' },
        { style: 'solid', smooth: false, size: 1, color: '#c084fc' },
        { style: 'solid', smooth: false, size: 1, color: '#fb7185' },
        { style: 'solid', smooth: false, size: 1, color: '#34d399' }
      ],
      tooltip: {
        offsetLeft: 12,
        offsetTop: 8,
        offsetRight: 12,
        offsetBottom: 8,
        showRule: 'always',
        showType: 'standard',
        title: {
          show: true,
          showName: true,
          showParams: true,
          size: 12,
          family: 'Segoe UI, Inter, sans-serif',
          weight: '600',
          color: colors.textStrong,
          marginLeft: 8,
          marginTop: 2,
          marginRight: 8,
          marginBottom: 2
        },
        legend: {
          size: 12,
          family: 'Segoe UI, Inter, sans-serif',
          color: colors.text,
          marginLeft: 8,
          marginTop: 2,
          marginRight: 8,
          marginBottom: 2,
          defaultValue: '—'
        }
      }
    },
    xAxis: {
      show: true,
      size: 'auto',
      axisLine: {
        show: true,
        color: colors.axis,
        size: 1
      },
      tickText: {
        show: true,
        color: colors.text,
        family: 'Segoe UI, Inter, sans-serif',
        weight: 'normal',
        size: 11,
        marginStart: 6,
        marginEnd: 6
      },
      tickLine: {
        show: false,
        size: 1,
        length: 3,
        color: colors.axis
      }
    },
    yAxis: {
      show: true,
      size: 'auto',
      axisLine: {
        show: true,
        color: colors.axis,
        size: 1
      },
      tickText: {
        show: true,
        color: colors.text,
        family: 'Segoe UI, Inter, sans-serif',
        weight: 'normal',
        size: 11,
        marginStart: 6,
        marginEnd: 6
      },
      tickLine: {
        show: false,
        size: 1,
        length: 3,
        color: colors.axis
      }
    },
    separator: {
      size: 1,
      color: colors.axis,
      fill: true,
      activeBackgroundColor: dark ? 'rgba(245, 184, 61, 0.12)' : 'rgba(217, 119, 6, 0.1)'
    },
    crosshair: {
      show: true,
      horizontal: {
        show: true,
        line: {
          show: true,
          style: 'dashed',
          dashedValue: [4, 3],
          size: 1,
          color: colors.crosshair
        },
        text: {
          show: true,
          style: 'fill',
          color: colors.crosshairText,
          size: 11,
          family: 'Segoe UI, Inter, sans-serif',
          weight: '500',
          borderStyle: 'solid',
          borderSize: 0,
          borderColor: 'transparent',
          borderRadius: 3,
          paddingLeft: 5,
          paddingRight: 5,
          paddingTop: 3,
          paddingBottom: 3,
          backgroundColor: colors.crosshairBg
        }
      },
      vertical: {
        show: true,
        line: {
          show: true,
          style: 'dashed',
          dashedValue: [4, 3],
          size: 1,
          color: colors.crosshair
        },
        text: {
          show: true,
          style: 'fill',
          color: colors.crosshairText,
          size: 11,
          family: 'Segoe UI, Inter, sans-serif',
          weight: '500',
          borderStyle: 'solid',
          borderSize: 0,
          borderColor: 'transparent',
          borderRadius: 3,
          paddingLeft: 5,
          paddingRight: 5,
          paddingTop: 3,
          paddingBottom: 3,
          backgroundColor: colors.crosshairBg
        }
      }
    },
    overlay: {
      point: {
        color: colors.overlay,
        borderColor: `${colors.overlay}66`,
        borderSize: 1,
        radius: 4,
        activeColor: colors.overlay,
        activeBorderColor: `${colors.overlay}99`,
        activeBorderSize: 2,
        activeRadius: 5
      },
      line: {
        style: 'solid',
        smooth: false,
        color: colors.overlay,
        size: 1.5,
        dashedValue: [3, 3]
      },
      rect: {
        style: 'stroke_fill',
        color: `${colors.overlay}18`,
        borderColor: colors.overlay,
        borderSize: 1,
        borderRadius: 2,
        borderStyle: 'solid',
        borderDashedValue: [3, 3]
      },
      polygon: {
        style: 'stroke_fill',
        color: `${colors.overlay}18`,
        borderColor: colors.overlay,
        borderSize: 1,
        borderStyle: 'solid',
        borderDashedValue: [3, 3]
      },
      circle: {
        style: 'stroke_fill',
        color: `${colors.overlay}18`,
        borderColor: colors.overlay,
        borderSize: 1,
        borderStyle: 'solid',
        borderDashedValue: [3, 3]
      },
      arc: {
        style: 'solid',
        color: colors.overlay,
        size: 1.5,
        dashedValue: [3, 3]
      },
      text: {
        style: 'fill',
        color: '#f8fafc',
        size: 12,
        family: 'Segoe UI, Inter, sans-serif',
        weight: 'normal',
        borderStyle: 'solid',
        borderDashedValue: [2, 2],
        borderSize: 1,
        borderRadius: 4,
        borderColor: colors.overlay,
        paddingLeft: 6,
        paddingRight: 6,
        paddingTop: 4,
        paddingBottom: 4,
        backgroundColor: '#1a2230'
      }
    }
  }
}
