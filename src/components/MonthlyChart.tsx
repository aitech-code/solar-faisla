import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

/*
  Monthly use vs. estimated solar. Loaded only when results are shown, so the
  chart library does not slow down the first page load.
  The same numbers are available as a table under the chart (accessibility).
*/
export default function MonthlyChart(props: {
  labels: string[]
  use: number[]
  generation: number[]
  useLabel: string
  generationLabel: string
}) {
  const data = props.labels.map((label, i) => ({ label, use: props.use[i], generation: props.generation[i] }))
  return (
    // Charts read left-to-right (January first) in both languages.
    <div dir="ltr" className="h-72 w-full" role="img" aria-label={`${props.useLabel} / ${props.generationLabel}`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={0} angle={-55} textAnchor="end" height={56} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip formatter={(v) => `${Math.round(Number(v))} kWh`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="use" name={props.useLabel} fill="#64748b" radius={[3, 3, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="generation" name={props.generationLabel} fill="#f59e0b" radius={[3, 3, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
