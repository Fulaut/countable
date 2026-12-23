import type { Workout } from '@countable/shared';
import { Card, Txt, useColors } from '@countable/ui';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { Units } from '../domain/units';
import { setsLabel, workoutFacts } from '../domain/workouts';

/** A logged workout. Pressing it opens it for editing. */
export function WorkoutCard({ workout, units, title }: { workout: Workout; units: Units; title?: string }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${workout.name}`} onPress={() => router.push({ pathname: '/workout', params: { id: workout.id } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
      <Card>
        <View>
          <Txt variant="heading">{title ?? workout.name}</Txt>
          <Txt variant="small" muted>{workoutFacts(workout, units)}</Txt>
        </View>
        <View>
          {workout.exercises.map((e, i) => (
            <View key={e.id} style={{ paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
              <Txt>{e.name}</Txt>
              <Txt variant="small" muted>{setsLabel(e.sets, units)}</Txt>
              {e.comment ? <Txt variant="small">{e.comment}</Txt> : null}
            </View>
          ))}
        </View>
        {workout.comment ? <Txt>{workout.comment}</Txt> : null}
      </Card>
    </Pressable>
  );
}
