import { Component, useState, type ErrorInfo } from 'react';

import type { ErrorBoundaryProps } from '@marzi/ui-core';

import { Button } from './Button';
import { FullScreenMessage } from './FullScreenMessage';
import { Text } from './Text';

type ReportState = 'idle' | 'sent' | 'failed';
type State = { error: Error | null; report: ReportState };

/**
 * Catches a render crash anywhere below it and shows a plain-language screen
 * with a way forward, instead of a white screen.
 *
 * Mount it outermost — above SafeAreaProvider and TokensProvider — so a crash
 * in either is still caught. The fallback works without both.
 *
 * Reporting is the app's job (`onError` → Sentry), injected so this package
 * never imports an app's monitoring. A throw from either callback is
 * contained: a crash screen that itself crashes is a white screen.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, State> {
  state: State = { error: null, report: 'idle' };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error, report: 'idle' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    try {
      this.props.onError?.(error, info.componentStack ?? undefined);
    } catch (err) {
      console.warn('[ErrorBoundary] onError threw', err);
    }
  }

  private retry = () => this.setState({ error: null, report: 'idle' });

  private report = () => {
    const { error } = this.state;
    if (!error || !this.props.onReport) return;
    try {
      this.props.onReport(error);
      this.setState({ report: 'sent' });
    } catch (err) {
      console.warn('[ErrorBoundary] onReport threw', err);
      this.setState({ report: 'failed' });
    }
  };

  render() {
    const { error, report } = this.state;
    if (!error) return this.props.children;
    return (
      <CrashScreen
        error={error}
        report={report}
        onRetry={this.retry}
        onReport={this.props.onReport ? this.report : undefined}
      />
    );
  }
}

const REPORT_RESULT: Record<Exclude<ReportState, 'idle'>, string> = {
  sent: 'Thank you. The Marzi team has been told about this problem.',
  failed: 'We could not send the report just now. Please try again later.',
};

function CrashScreen({
  error,
  report,
  onRetry,
  onReport,
}: {
  error: Error;
  report: ReportState;
  onRetry: () => void;
  onReport?: () => void;
}) {
  const [showDetails, setShowDetails] = useState(false);

  return (
    <FullScreenMessage
      testID="crash-screen"
      icon="alert-circle-outline"
      title="Something went wrong"
      body="Sorry, this screen stopped working. Please try again."
      footnote={
        <>
          <Button tone="ghost" size="sm" onPress={() => setShowDetails((v) => !v)}>
            {showDetails ? 'Hide details' : 'Show details'}
          </Button>
          {showDetails ? (
            <Text variant="caption" tone="muted" selectable style={{ textAlign: 'center' }}>
              {String(error.message)}
            </Text>
          ) : null}
        </>
      }
    >
      <Button onPress={onRetry} size="lg" fullWidth>
        Try again
      </Button>
      {onReport && report !== 'sent' ? (
        <Button tone="outline" size="lg" fullWidth onPress={onReport}>
          Report this problem
        </Button>
      ) : null}
      {report !== 'idle' ? (
        <Text
          variant="body"
          tone="muted"
          accessibilityLiveRegion="polite"
          style={{ textAlign: 'center' }}
        >
          {REPORT_RESULT[report]}
        </Text>
      ) : null}
    </FullScreenMessage>
  );
}
