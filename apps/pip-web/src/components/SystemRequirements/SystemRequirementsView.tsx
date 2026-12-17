import type { PlatformInfo } from '@average.dev/pip-client';
import { Badge, Body1Strong, Caption1, Card, Subtitle2 } from '@fluentui/react-components';
import { ErrorCircleRegular } from '@fluentui/react-icons';
import { useSystemRequirementsStyles } from './SystemRequirementsView.styles';

export interface SystemRequirementsViewProps {
  platformInfo: PlatformInfo;
}

export function SystemRequirementsView({ platformInfo }: SystemRequirementsViewProps) {
  const styles = useSystemRequirementsStyles();
  const failedRequirements = platformInfo.requirements.filter((req) => !req.satisfied);
  const displayRequirements =
    failedRequirements.length > 0 ? failedRequirements : platformInfo.requirements;

  return (
    <main className={styles.page} aria-label="System Requirements Not Met">
      <div className={styles.container}>
        <Card className={styles.heroCard}>
          <div className={styles.heroHeader}>
            <div className={styles.iconBadge} aria-hidden="true">
              <ErrorCircleRegular fontSize={22} />
            </div>
            <div className={styles.heroMeta}>
              <Subtitle2 as="h2">System Requirements Not Met</Subtitle2>
              <Caption1 className={styles.subtitle}>
                PeekBox cannot start picture-in-picture overlays on this system until the following
                requirements are met.
              </Caption1>
            </div>
          </div>

          <div className={styles.versionRow}>
            <Badge appearance="tint" color="subtle" size="medium">
              {`Detected: ${platformInfo.osVersion || platformInfo.os}`}
            </Badge>
          </div>
        </Card>

        <div className={styles.reqList}>
          {displayRequirements.map((req) => (
            <Card key={req.id} className={styles.reqCard}>
              <div className={styles.reqTopRow}>
                <Body1Strong>{req.title}</Body1Strong>
                <Badge appearance="tint" color={req.satisfied ? 'success' : 'danger'} size="small">
                  {req.satisfied ? 'Met' : 'Required'}
                </Badge>
              </div>
              <Caption1 className={styles.subtitle}>{req.description}</Caption1>
              <div className={styles.versionRow}>
                <Badge appearance="outline" color="informative" size="small">
                  {`Required: ${req.required}`}
                </Badge>
                <Badge appearance="outline" color="subtle" size="small">
                  {`Current: ${req.current}`}
                </Badge>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </main>
  );
}
