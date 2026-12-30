import React, { useId } from 'react';
import { InputAccessoryView, Keyboard, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { color, radius } from './homeDesign';

// A TextInput with a "Done" button that closes the keyboard. Use it just like TextInput.
// - iOS: a "Done" button floats above the keyboard. iOS attaches it to only one text box, so
//   each box has its own.
// - Android: the keyboard's action key becomes Done (✓)
export default function DoneInput(props) {
  const id = useId();
  // Multiline: the return key still starts a new line
  const returnKey = props.multiline ? null : { returnKeyType: 'done', onSubmitEditing: Keyboard.dismiss };

  return (
    <>
      <TextInput {...returnKey} {...props} inputAccessoryViewID={id} />
      {Platform.OS === 'ios' && (
        <InputAccessoryView nativeID={id}>
          <View style={styles.row} pointerEvents="box-none">
            <TouchableOpacity style={styles.button} onPress={Keyboard.dismiss} hitSlop={10} activeOpacity={0.8} accessibilityRole="button">
              <Text style={styles.done}>Done</Text>
            </TouchableOpacity>
          </View>
        </InputAccessoryView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // No background — only the button shows
  row: {
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  button: {
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: color.accent,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  done: {
    color: color.accent,
    fontSize: 15,
    fontWeight: '700',
  },
});
