// Desktop title-bar navigation and mobile drawer. Pressing the selected
// view again hides the sidebar; another view opens it in place.
import { Icon } from '../icons.jsx'
import logoUrl from '../../assets/logo-small.png'
import { labelWithShortcut } from '../../lib/commands/shortcut-labels.js'

export function ActivityHome({ isMobile, home, t, onHome }) {
  return (
    <button
      className={`activity-item activity-home${home ? ' active' : ''}`}
      title={t('nav.home')}
      aria-label={t('nav.home')}
      aria-pressed={home}
      onClick={onHome}
    >
      <img className="activity-logo" src={logoUrl} alt="QText" />
      {!isMobile && <span className="activity-label">QText</span>}
    </button>
  )
}

export default function ActivityBar({
  isMobile, homeButton, sidebarMode, sidebarOpen, settingsActive, effectiveKeybindings, t,
  onFiles, onOutline, onSearch, onToggleSidebar, onSettings
}) {
  const toggleLabel = t(sidebarOpen ? 'side.collapsePane' : 'side.expandPane')
  const showing = (mode) => sidebarOpen && sidebarMode === mode
  const view = (mode, open) => () => (showing(mode) ? onToggleSidebar() : open())
  return (
    <div className="activity-bar">
      {homeButton}
      {!isMobile && (
        <button
          className="icon-btn drag-no activity-collapse"
          title={labelWithShortcut(toggleLabel, 'view.toggleSidebar', effectiveKeybindings)}
          aria-label={toggleLabel}
          aria-expanded={sidebarOpen}
          onClick={onToggleSidebar}
        >
          <Icon name="sidebar" size={17} />
        </button>
      )}
      <button
        className={`activity-item activity-files${showing('files') ? ' active' : ''}`}
        title={labelWithShortcut(t('cmd.files'), 'view.showFiles', effectiveKeybindings)}
        aria-label={t('cmd.files')}
        onClick={view('files', onFiles)}
        aria-pressed={showing('files')}
      >
        <Icon name="folder" size={20} />
      </button>
      <button
        className={`activity-item activity-outline${showing('outline') ? ' active' : ''}`}
        title={labelWithShortcut(t('outline.title'), 'view.showOutline', effectiveKeybindings)}
        aria-label={t('outline.title')}
        onClick={view('outline', onOutline)}
        aria-pressed={showing('outline')}
      >
        <Icon name="outline" size={20} />
      </button>
      <button
        className={`activity-item activity-search${showing('search') ? ' active' : ''}`}
        title={labelWithShortcut(t('cmd.globalSearch'), 'view.globalSearch', effectiveKeybindings)}
        aria-label={t('cmd.globalSearch')}
        onClick={view('search', onSearch)}
        aria-pressed={showing('search')}
      >
        <Icon name="search" size={20} />
      </button>
      {isMobile && <div className="activity-spacer" />}
      <button
        className={`activity-item activity-settings${settingsActive ? ' active' : ''}`}
        title={labelWithShortcut(t('nav.settings'), 'app.settings', effectiveKeybindings)}
        aria-label={t('nav.settings')}
        aria-pressed={settingsActive}
        onClick={onSettings}
      >
        <Icon name="gear" size={20} />
      </button>
    </div>
  )
}
