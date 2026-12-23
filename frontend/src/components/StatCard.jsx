import Icon from './Icon.jsx'

export default function StatCard({ label, value, change, note, icon, tone = 'blue', chart }) {
  return (
    <article className="stat-card">
      <div className="stat-topline">
        <span className={`stat-icon stat-${tone}`}><Icon name={icon} size={19} /></span>
        {change && <span className="stat-change"><Icon name="trend" size={14} /> {change}</span>}
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-bottom"><span>{note}</span>{chart && <span className={`sparkline spark-${tone}`} aria-hidden="true">{chart}</span>}</div>
    </article>
  )
}
