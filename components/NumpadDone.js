import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, InputAccessoryView, Keyboard, Platform } from 'react-native';

// "Done" for number pads — the iOS number pad has no Done / return key.
//
// Usage on a numeric TextInput:   {...numpadDoneProps}
// and render <NumpadDoneBar /> once on that screen (inside the Modal, for inputs in a modal).
// - iOS: a bar with "Done" sits on top of the number pad
// - Android: the keyboard's action key becomes Done (✓) and closes the keyboard

export const NUMPAD_DONE_ID = 'numpadDone';

export const numpadDoneProps = {
  inputAccessoryViewID: NUMPAD_DONE_ID,
  returnKeyType: 'done',
  onSubmitEditing: Keyboard.dismiss,
};

export function NumpadDoneBar() {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={NUMPAD_DONE_ID}>
      <View style={styles.bar}>
        <TouchableOpacity onPress={Keyboard.dismiss} hitSlop={10}>
          <Text style={styles.done}>Done</Text>
        </TouchableOpacity>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    backgroundColor: '#1C1C1E',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  done: {
    color: '#C6F135', // lime
    fontSize: 16,
    fontWeight: '700',
  },
});
