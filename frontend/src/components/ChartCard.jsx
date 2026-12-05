import { ArcElement, BarElement, CategoryScale, Chart, Legend, LinearScale, Tooltip } from 'chart.js'
import { Bar, Doughnut } from 'react-chartjs-2'
import Panel from './Panel'
import EmptyState from './EmptyState'

Chart.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend)
Chart.defaults.font.family = 'Inter, system-ui, sans-serif'
Chart.defaults.color = '#747D77'

const COLORS = ['#064B3C', '#D6A43A', '#7FA68C', '#25332D', '#E9CC8A', '#B9CDBF']

export default function ChartCard({ title, labels, values, type = 'bar', label = 'Count', color = '#064B3C' }) {
  const data = {
    labels,
    datasets: [{ label, data: values, backgroundColor: type === 'bar' ? color : COLORS, borderWidth: type === 'bar' ? 0 : 2, borderRadius: type === 'bar' ? 4 : 0, maxBarThickness: 42 }],
  }
  const options = { responsive: true, maintainAspectRatio: false }
  return (
    <Panel title={title}>
      {values.some(Boolean) ? (
        <div className="chart" role="img" aria-label={`${title}: ${labels.map((l, i) => `${l} ${values[i]}`).join(', ')}`}>
          {type === 'bar'
            ? <Bar data={data} options={{ ...options, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } }} />
            : <Doughnut data={data} options={{ ...options, cutout: '62%', plugins: { legend: { position: 'bottom' } } }} />}
        </div>
      ) : <EmptyState title="No data to chart" />}
    </Panel>
  )
}
