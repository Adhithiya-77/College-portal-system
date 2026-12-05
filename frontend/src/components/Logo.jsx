export default function Logo({ small }) {
  return (
    <span className={`logo ${small ? 'logo-sm' : ''}`}>
      <img src="/images/logo.svg" alt="" />
      <span>Campus<b>Connect</b></span>
    </span>
  )
}
