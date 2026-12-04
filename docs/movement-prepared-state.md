# Final prepared turn state in ordinary Move

The ordinary Move write now uses the local turn state returned by its final
preparation for the replacement base, maneuver maximum and existing trace prefix.
Its expenditure already came from that same prepared local state. This prevents
mixing a fresh budget calculation with an older turn-state object captured before
the final asynchronous participant gathering.

An acknowledged trace, maneuver maximum or additional field which arrives before
the final local capture is retained alongside the new movement values. Earlier
captures and handling-refresh changes still produce fresh final preparation.
Other action branches, pure formulas, gathering, Preview and normalized snapshot
shape are unchanged.

This is consistency within one prepared result, not a new concurrency fence.
Own data can still change after the final capture, after the consumer checkpoints
or during the subsequent Actor update. Full read sets, native constraints,
atomicity, durable recovery and source conformance remain separate gates.

Four focused characterizations cover state acknowledged before capture, during
initial gathering, during handling refresh and during final gathering. They check
the retained trace/marker/maneuver, fresh expenditure and committed pose. They do
not establish new movement-rule outcomes or post-capture freshness.

The `1cc172a` browser benchmark retains its exact archive attribution. Its timed
pure, gather, Preview and prepared-graphic paths are unchanged by this correction;
the ordinary Move document-write merge is outside those measurements. No current
Move-persistence latency or uniform speedup claim is added.
