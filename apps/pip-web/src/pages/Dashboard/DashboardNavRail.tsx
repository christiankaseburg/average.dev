import { useState } from 'react';
import { Tooltip, mergeClasses } from '@fluentui/react-components';
import {
  AppsFilled,
  AppsRegular,
  NavigationRegular,
  SettingsFilled,
  SettingsRegular,
} from '@fluentui/react-icons';
import { useDashboardPageStyles } from './DashboardPage.styles';

export type DashboardView = 'dashboard' | 'settings';

export interface DashboardNavRailProps {
  activeView: DashboardView;
  onViewChange: (view: DashboardView) => void;
}

export function DashboardNavRail({ activeView, onViewChange }: DashboardNavRailProps) {
  const styles = useDashboardPageStyles();
  const [isExpanded, setIsExpanded] = useState(false);

  return (
    <aside
      data-expanded={isExpanded ? 'true' : 'false'}
      className={mergeClasses(styles.navRail, !isExpanded && styles.navRailCollapsed)}
    >
      <Tooltip
        content={isExpanded ? 'Collapse navigation' : 'Expand navigation'}
        positioning="after"
        relationship="label"
      >
        <button
          type="button"
          className={styles.navToggleBtn}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? 'Collapse navigation' : 'Expand navigation'}
          onClick={() => setIsExpanded((prev) => !prev)}
        >
          <span className={styles.navIcon} aria-hidden="true">
            <NavigationRegular fontSize={18} />
          </span>
        </button>
      </Tooltip>

      <nav
        role="tablist"
        aria-orientation="vertical"
        aria-label="Primary navigation"
        className={styles.navList}
      >
        <div className={styles.navGroup}>
          <Tooltip content="Dashboard" positioning="after" relationship="label">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'dashboard'}
              aria-label="Dashboard"
              className={mergeClasses(
                styles.navItem,
                activeView === 'dashboard' && styles.navItemActive,
              )}
              onClick={() => onViewChange('dashboard')}
            >
              <span
                className={mergeClasses(
                  styles.navIcon,
                  activeView === 'dashboard' && styles.navIconActive,
                )}
                aria-hidden="true"
              >
                {activeView === 'dashboard' ? (
                  <AppsFilled fontSize={18} />
                ) : (
                  <AppsRegular fontSize={18} />
                )}
              </span>
              {isExpanded && <span className={styles.navLabel}>Dashboard</span>}
            </button>
          </Tooltip>
        </div>

        <div className={styles.navFooter}>
          <Tooltip content="Settings" positioning="after" relationship="label">
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'settings'}
              aria-label="Settings"
              className={mergeClasses(
                styles.navItem,
                activeView === 'settings' && styles.navItemActive,
              )}
              onClick={() => onViewChange('settings')}
            >
              <span
                className={mergeClasses(
                  styles.navIcon,
                  activeView === 'settings' && styles.navIconActive,
                )}
                aria-hidden="true"
              >
                {activeView === 'settings' ? (
                  <SettingsFilled fontSize={18} />
                ) : (
                  <SettingsRegular fontSize={18} />
                )}
              </span>
              {isExpanded && <span className={styles.navLabel}>Settings</span>}
            </button>
          </Tooltip>
        </div>
      </nav>
    </aside>
  );
}
