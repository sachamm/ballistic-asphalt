# Speed admission before handling refresh

The speed command runs its existing synchronous checks before the shared handling
equipment refresh can write derived handling values. It discards that first result
and prepares again afterward, using fresh Actor, crew, equipment, power, performance
and local turn-state inputs. Initially illegal speed requests reject without that
derived write. A change made during the asynchronous refresh can still reject
afterward, retaining the preceding refresh and external changes.

The private preparation extracts existing special-maneuver, cycle reverse,
wheel-loss, phase movement, driver, power and numeric speed checks. Rules and
effect statements are unchanged. Valid unchanged-target requests still use the
turn's speed change; deceleration can remain above powered limits; existing
fractional steps, full-stop reversal and braking behavior remain. Speed does not
acquire a Token requirement or source-counter selection from this extraction.

This is bounded admission ordering. The captured encounter is not replaced with a
fresh complete read set; the existing driver check also consults the live encounter.
Speed remains outside the movement/attack authority checkpoints. Rapid braking
still awaits another handling refresh inside control resolution, and later speed,
equipment and tire effects retain existing partial-failure behavior. No atomicity,
general concurrency fencing, durable recovery or new source-rule claim follows.
