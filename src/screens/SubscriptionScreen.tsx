import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Banner, Button, Chip, Text } from 'react-native-paper';
import { Tile } from '../components/Tile';
import { useFeedback } from '../components/Feedback';
import { SubscriptionService } from '../services/SubscriptionService';
import { useCloneStore } from '../store/cloneStore';
import type { PlanDefinition } from '../types';
import { errorMessage } from '../utils/errors';

export function SubscriptionScreen() {
  const { notify } = useFeedback();
  const subscription = useCloneStore(s => s.subscription);
  const used = useCloneStore(s => s.instances.length);
  const billing = SubscriptionService.isBillingAvailable();

  const choose = async (plan: PlanDefinition) => {
    try {
      await SubscriptionService.purchase(plan.id);
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!billing && (
        <Banner visible icon="cart-off">
          In-app purchases are not available yet. All users are on the Free plan
          for now.
        </Banner>
      )}
      <Text variant="bodyMedium" style={styles.muted}>
        Plans set how many instance records you can keep. Quotas do not
        guarantee that any number of apps can run at the same time.
      </Text>
      {SubscriptionService.plans.map(plan => {
        const current = subscription?.planName === plan.name;
        return (
          <Tile key={plan.id} tone={current ? 'primary' : 'low'}>
            <View style={styles.plan}>
              <View style={styles.planHeader}>
                <View style={styles.flex}>
                  <Text variant="titleLarge" style={styles.bold}>
                    {plan.name}
                  </Text>
                  <Text variant="bodySmall" style={styles.muted}>
                    {plan.description}
                  </Text>
                </View>
                {current && (
                  <Chip compact icon="check">
                    Current
                  </Chip>
                )}
              </View>
              <Text variant="titleMedium">
                {plan.instanceLimit === null
                  ? 'Configurable quota'
                  : `${plan.instanceLimit} instances`}
              </Text>
              {plan.features.map(f => (
                <Text key={f} variant="bodyMedium" style={styles.muted}>
                  • {f}
                </Text>
              ))}
              {current ? (
                <Text variant="labelLarge" style={styles.usage}>
                  Using {used} of {subscription?.instanceLimit}
                </Text>
              ) : (
                <Button
                  mode="contained-tonal"
                  disabled={!billing}
                  onPress={() => choose(plan)}
                  style={styles.choose}
                >
                  {plan.id === 'BUSINESS'
                    ? 'Contact sales'
                    : `Choose ${plan.name}`}
                </Button>
              )}
            </View>
          </Tile>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  muted: { opacity: 0.75 },
  plan: { padding: 20, gap: 6 },
  planHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  usage: { marginTop: 8 },
  choose: { marginTop: 12, alignSelf: 'flex-start' },
});
