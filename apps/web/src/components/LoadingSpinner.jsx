export default function LoadingSpinner({ label = 'Loading…' }) {
  return <div className="spinner-wrap" role="status"><span className="spinner" />{label}</div>
}
