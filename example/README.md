# Hand Drawn Analytics — Example

A demo app for the `hand_drawn_analytics` package: a single dashboard page
whose every chart and table runs an `analytics_toolkit` query over raw records
and renders the result with `hand_drawn_toolkit`. Nothing on screen is a
hand-drawn chart literal: edit the data and the affected charts recompute. It
runs live, built from the latest release, at
[www.resengi.io/hand_drawn_analytics](https://www.resengi.io/hand_drawn_analytics/).

## Running the Example

Like the package, the example needs Flutter 3.47 or later. In the repository
its web folder is checked in, so from the example directory
`flutter run -d chrome` runs it as it is. Its other platform folders are not:
create those you run on (`--empty` keeps `flutter create` from adding a test
of its own), then run it:

```bash
flutter create --empty --platforms=android,ios .
flutter run
```

## What It Demonstrates

- **`AnalyticsScope`** around the page, giving every widget below it the two
  data sources, a shared cache and a palette.
- **Event controls**: "Add event" and "Change window"; the charts that read
  those records recompute.
- **Saved dashboard (spec-driven)**: `HandDrawnAnalyticsCard`s that decode a
  persisted `AnalyticsWidgetSpec` (query, display type and date range, all
  JSON), run it end to end, and own their loading, empty and error states. The
  display type is a runtime string resolved by the dispatcher.
- **Resizable table (spec-driven)**: a table card whose columns are dragged to
  resize, reached through the table slot of an `AnalyticsWidgetBuilders`
  registry. The widths are the app's own, restored from its state and saved
  back through a callback.
- **Resizable table (direct, no card)**: the same `HandDrawnTableView` fed a
  hard-coded `TableMapping`, with no card, query or reload around it.
- **Query-backed widgets (direct)**: `HandDrawnAnalyticsBarChart` (single and
  stacked), `HandDrawnAnalyticsLineChart` and `HandDrawnAnalyticsScatterPlot`,
  each built in code from a query and a styling template. The bar and line
  charts have typed tap callbacks (`BarHitTestResult`, `LineHitTestResult`),
  and `onTapMiss` clears the readout; the stacked bar chart has a
  legend-layout toggle that swaps the template's `legendConfig`.
- **Recent events**: the raw records the charts are computed from.
- **Habit streaks**: a second source, shown through a spec-driven streak
  leaderboard (`StreakMeasure`), with a habit grid to edit beneath it.

## How It Works

The example is a single `main.dart`. Two in-memory sources, events and daily
habit check-ins, are seeded deterministically, so the dashboard has real data
without needing a data layer.
