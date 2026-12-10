import { useState } from 'react';
import { Alert, Keyboard, View } from 'react-native';
import { endpoint } from '../data/http';
import { MatchError } from '../domain/match';
import { useIsland } from '../presentation/runtime';
import { Body, Busy, Button, Heading, Input, Notice, Page, Panel, styles } from '../presentation/ui';

export default function SettingsScreen() {
  const { l, settings, ready, configured, session, apply, signOut } = useIsland();
  const [draft, changeServer] = useState<string | null>(null);
  const server = draft ?? configured ?? settings.server ?? '';
  const [issue, setIssue] = useState<'configuration' | 'storage' | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  async function update(next: typeof settings, announce = false) {
    setBusy(true);
    setIssue(null);
    setSaved(false);
    try {
      await apply(next);
      if (announce) changeServer(null);
      setSaved(announce);
    }
    catch (error) { setIssue(error instanceof MatchError ? 'configuration' : 'storage'); }
    finally { setBusy(false); }
  }
  async function saveServer() {
    Keyboard.dismiss();
    const text = server.trim();
    try {
      const address = text ? endpoint(text, __DEV__).href : null;
      await update({ ...settings, server: address }, true);
    } catch { setIssue('configuration'); }
  }
  return <Page>
    {!ready ? <Busy /> : <>
      <Panel>
        <Heading>{l.language}</Heading>
        <View style={styles.row}>
          {(['en', 'tr'] as const).map((language) =>
            <Button key={language} disabled={busy} selected={settings.language === language}
              onPress={() => { void update({ ...settings, language }); }}>{language === 'en' ? 'English' : 'Türkçe'}</Button>)}
        </View>
      </Panel>
      <Panel>
        <Heading>{l.appearance}</Heading>
        <View style={styles.row}>
          {(['system', 'light', 'dark'] as const).map((appearance) =>
            <Button key={appearance} disabled={busy} selected={settings.appearance === appearance}
              onPress={() => { void update({ ...settings, appearance }); }}>{l[appearance]}</Button>)}
        </View>
      </Panel>
      <Panel>
        <Heading>{l.server}</Heading>
        <Body>{l.serverHelp}</Body>
        <Input label={l.serverLabel} autoCapitalize="none" autoCorrect={false} keyboardType="url"
          value={server} onChangeText={changeServer} maxLength={240} />
        <Button primary disabled={busy} onPress={() => { void saveServer(); }}>{l.save}</Button>
        {saved && <Body>{l.saved}</Body>}
        {session && <Button disabled={busy} onPress={() => Alert.alert(l.signOut, l.signOutText, [
          { text: l.cancel, style: 'cancel' },
          { text: l.signOut, style: 'destructive', onPress: () => { void signOut().catch(() => setIssue('storage')); } },
        ])}>{l.signOut}</Button>}
      </Panel>
      {issue && <Notice>{issue === 'storage' ? l.storage : l.errors.configuration}</Notice>}
    </>}
  </Page>;
}
