import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionsPanel } from '../components/ConnectionsPanel';
import { ScreenTop } from '../components/vendors/kit';
import { colors } from '../theme';

/** Store connections and order sync (review 29 Nov, sections 4 and 5). Also asked once during setup. */
export default function Connections() {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenTop title="Store connections" fallback="/profile" />
      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <ConnectionsPanel />
      </ScrollView>
    </SafeAreaView>
  );
}
