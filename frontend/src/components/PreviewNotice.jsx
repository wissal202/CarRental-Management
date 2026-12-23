import Icon from './Icon.jsx'

export default function PreviewNotice({ children = 'Écran en aperçu — les données seront reliées à l’API dans une prochaine étape.' }) {
  return <div className="preview-notice"><Icon name="clock" size={16} /><span>{children}</span></div>
}
