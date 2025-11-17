import React, { useState } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../context/ThemeContext';

const ChatbotModal = ({ visible, onClose }) => {
  const { theme } = useTheme();
  const [messages, setMessages] = useState([
    { id: 1, text: '👋 Hi! I\'m BinWise Assistant. Ask me anything about waste management, recycling, or sustainability!', sender: 'bot' },
  ]);
  const [inputText, setInputText] = useState('');

  const handleSend = () => {
    if (inputText.trim() === '') return;

    // Add user message
    const userMessage = { id: Date.now(), text: inputText, sender: 'user' };
    setMessages(prev => [...prev, userMessage]);

    // Simple bot response (you can integrate Gemini API here)
    setTimeout(() => {
      const botResponse = {
        id: Date.now() + 1,
        text: getBotResponse(inputText),
        sender: 'bot',
      };
      setMessages(prev => [...prev, botResponse]);
    }, 500);

    setInputText('');
  };

  const getBotResponse = (input) => {
    const lowerInput = input.toLowerCase();
    
    if (lowerInput.includes('plastic')) {
      return '🔵 Plastic waste takes 400-1000 years to decompose! Reuse plastic containers, recycle when possible, and avoid single-use plastics.';
    } else if (lowerInput.includes('paper')) {
      return '📄 Paper is recyclable! Make sure it\'s clean and dry. Recycling 1 ton of paper saves 17 trees.';
    } else if (lowerInput.includes('metal') || lowerInput.includes('aluminium')) {
      return '🔩 Metal is 100% recyclable! Aluminum cans can be recycled infinitely without losing quality.';
    } else if (lowerInput.includes('glass')) {
      return '🥛 Glass is also infinitely recyclable! Clean glass bottles and jars before recycling.';
    } else if (lowerInput.includes('compost') || lowerInput.includes('organic')) {
      return '🍃 Organic waste can be composted! Food scraps, leaves, and yard waste make great compost.';
    } else {
      return '🤖 I can help you with waste management tips! Try asking about plastic, paper, metal, glass, or composting.';
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.modalOverlay}>
        <View style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: theme.colors.primary }]}>
            <View style={styles.headerLeft}>
              <Icon name="smart-toy" size={28} color="#fff" />
              <Text style={styles.headerTitle}>BinWise Assistant</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Icon name="close" size={24} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Messages */}
          <ScrollView style={styles.messagesContainer} contentContainerStyle={styles.messagesContent}>
            {messages.map(msg => (
              <View
                key={msg.id}
                style={[
                  styles.messageBubble,
                  msg.sender === 'user'
                    ? { ...styles.userBubble, backgroundColor: theme.colors.primary }
                    : { ...styles.botBubble, backgroundColor: theme.colors.card },
                ]}>
                <Text
                  style={[
                    styles.messageText,
                    { color: msg.sender === 'user' ? '#fff' : theme.colors.text },
                  ]}>
                  {msg.text}
                </Text>
              </View>
            ))}
          </ScrollView>

          {/* Input */}
          <View style={[styles.inputContainer, { backgroundColor: theme.colors.card }]}>
            <TextInput
              style={[styles.input, { color: theme.colors.text, backgroundColor: theme.colors.surface }]}
              placeholder="Ask me anything..."
              placeholderTextColor={theme.colors.textSecondary}
              value={inputText}
              onChangeText={setInputText}
              onSubmitEditing={handleSend}
            />
            <TouchableOpacity
              onPress={handleSend}
              style={[styles.sendButton, { backgroundColor: theme.colors.primary }]}>
              <Icon name="send" size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContainer: { height: '85%', borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 15, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff', marginLeft: 10 },
  closeButton: { padding: 5 },
  messagesContainer: { flex: 1, padding: 15 },
  messagesContent: { paddingBottom: 20 },
  messageBubble: { marginBottom: 10, padding: 12, borderRadius: 15, maxWidth: '80%' },
  userBubble: { alignSelf: 'flex-end' },
  botBubble: { alignSelf: 'flex-start' },
  messageText: { fontSize: 15, lineHeight: 20 },
  inputContainer: { flexDirection: 'row', padding: 10, alignItems: 'center' },
  input: { flex: 1, padding: 12, borderRadius: 25, marginRight: 10, fontSize: 15 },
  sendButton: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
});

export default ChatbotModal;
