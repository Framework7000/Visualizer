import dark from '../assets/logo-dark.webp'
import light from '../assets/logo-light.webp'

export default function Logo() {
  return (
    <span className="cx-logo">
      <img className="for-dark" src={dark} alt="GradeNext" width={83} height={38} />
      <img className="for-light" src={light} alt="" width={83} height={38} />
      <span>Code<b>Next</b></span>
    </span>
  )
}
