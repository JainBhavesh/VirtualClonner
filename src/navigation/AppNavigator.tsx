import React from 'react';
import {
  type BottomTabBarProps,
  createBottomTabNavigator,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CommonActions, useNavigation } from '@react-navigation/native';
import {
  BottomNavigation,
  Icon,
  IconButton,
  type MD3Theme,
  useTheme,
} from 'react-native-paper';
import { DashboardScreen } from '../screens/DashboardScreen';
import { InstalledAppsScreen } from '../screens/InstalledAppsScreen';
import { InstanceDetailsScreen } from '../screens/InstanceDetailsScreen';
import { InstanceListScreen } from '../screens/InstanceListScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { SubscriptionScreen } from '../screens/SubscriptionScreen';
import type { RootStackParamList, TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const tabIcon =
  (name: string, focusedName: string) =>
  ({
    color,
    size,
    focused,
  }: {
    color: string;
    size: number;
    focused: boolean;
  }) =>
    <Icon source={focused ? focusedName : name} color={color} size={size} />;

/** Material 3 navigation bar (pill indicator) for the bottom tabs. */
function MaterialTabBar({
  navigation,
  state,
  descriptors,
  insets,
}: BottomTabBarProps) {
  return (
    <BottomNavigation.Bar
      navigationState={state}
      safeAreaInsets={insets}
      onTabPress={({ route, preventDefault }) => {
        const event = navigation.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });
        if (event.defaultPrevented) {
          preventDefault();
        } else {
          navigation.dispatch({
            ...CommonActions.navigate(route.name, route.params),
            target: state.key,
          });
        }
      }}
      renderIcon={({ route, focused, color }) =>
        descriptors[route.key]?.options.tabBarIcon?.({
          focused,
          color,
          size: 24,
        }) ?? null
      }
      getLabelText={({ route }) => {
        const label = descriptors[route.key]?.options.tabBarLabel;
        return typeof label === 'string'
          ? label
          : descriptors[route.key]?.options.title ?? route.name;
      }}
    />
  );
}

const renderTabBar = (props: BottomTabBarProps) => (
  <MaterialTabBar {...props} />
);

function headerOptions(theme: MD3Theme) {
  return {
    headerStyle: { backgroundColor: theme.colors.surface },
    headerTintColor: theme.colors.onSurface,
    headerShadowVisible: false,
    headerTitleStyle: { fontSize: 22, fontWeight: '500' as const },
  };
}

function SettingsButton() {
  const navigation = useNavigation();
  return (
    <IconButton
      icon="cog-outline"
      accessibilityLabel="Settings"
      onPress={() => navigation.navigate('Settings')}
    />
  );
}

function Tabs() {
  const theme = useTheme();
  return (
    <Tab.Navigator
      tabBar={renderTabBar}
      screenOptions={{
        ...headerOptions(theme),
        headerTitleAlign: 'left',
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'VirtualCloner',
          tabBarLabel: 'Dashboard',
          tabBarIcon: tabIcon('view-dashboard-outline', 'view-dashboard'),
          headerRight: SettingsButton,
        }}
      />
      <Tab.Screen
        name="InstalledApps"
        component={InstalledAppsScreen}
        options={{
          title: 'Installed apps',
          tabBarLabel: 'Apps',
          tabBarIcon: tabIcon('apps', 'apps'),
        }}
      />
      <Tab.Screen
        name="InstanceList"
        component={InstanceListScreen}
        options={{
          title: 'Instances',
          tabBarIcon: tabIcon('layers-outline', 'layers'),
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const theme = useTheme();
  return (
    <Stack.Navigator
      screenOptions={{
        ...headerOptions(theme),
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen
        name="Tabs"
        component={Tabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="InstanceDetails"
        component={InstanceDetailsScreen}
        options={{ title: 'Instance details' }}
      />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={{ title: 'Plans' }}
      />
      <Stack.Screen name="Settings" component={SettingsScreen} />
    </Stack.Navigator>
  );
}
