import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, Message, ChannelType } from 'discord.js';

@Injectable()
export class AIChatService {
  private readonly logger = new Logger(AIChatService.name);
  private conversationHistory: Map<string, Array<{ role: string; content: string }>> = new Map();
  private readonly MAX_HISTORY = 10; // Keep last 10 messages for context

  constructor(private configService: ConfigService) {}

  setup(client: Client) {
    client.on('messageCreate', async (message: Message) => {
      await this.handleMessage(message);
    });

    this.logger.log('🤖 AI Chat service initialized');
  }

  private async handleMessage(message: Message) {
    try {
      // Ignore bot messages
      if (message.author.bot) return;

      const aiChannelId = this.configService.get<string>('AI_CHAT_CHANNEL_ID');
      
      // Only respond in the configured AI chat channel
      if (message.channelId !== aiChannelId) return;

      this.logger.log(`💬 AI Chat request from ${message.author.username}: ${message.content}`);

      // Show typing indicator
      if ('sendTyping' in message.channel) {
        await message.channel.sendTyping();
      }

      // Get or create conversation history for this channel
      const channelId = message.channelId;
      if (!this.conversationHistory.has(channelId)) {
        this.conversationHistory.set(channelId, []);
      }

      const history = this.conversationHistory.get(channelId)!;

      // Add user message to history
      history.push({
        role: 'user',
        content: `${message.author.username}: ${message.content}`
      });

      // Keep only last MAX_HISTORY messages
      if (history.length > this.MAX_HISTORY) {
        history.shift();
      }

      // Generate AI response
      const response = await this.generateAIResponse(history, message.author.username);

      // Add AI response to history
      history.push({
        role: 'assistant',
        content: response
      });

      // Send response (split if too long)
      if (response.length > 2000) {
        const chunks = this.splitMessage(response, 2000);
        for (const chunk of chunks) {
          await message.reply(chunk);
        }
      } else {
        await message.reply(response);
      }

      this.logger.log(`✅ AI response sent to ${message.author.username}`);
    } catch (error) {
      this.logger.error(`❌ Error in AI chat: ${error.message}`);
      
      try {
        await message.reply('Lo siento, tuve un problema procesando tu mensaje. ¿Puedes intentarlo de nuevo? 🤖');
      } catch (replyError) {
        this.logger.error(`Failed to send error message: ${replyError.message}`);
      }
    }
  }

  private async generateAIResponse(history: Array<{ role: string; content: string }>, username: string): Promise<string> {
    const apiKey = this.configService.get<string>('ABACUSAI_API_KEY');

    if (!apiKey) {
      throw new Error('ABACUSAI_API_KEY not configured');
    }

    // System prompt to define the AI's personality
    const systemPrompt = {
      role: 'system',
      content: `Eres un asistente amigable y útil del servidor de Discord de Ray, un streamer.

Tu personalidad:
- Eres casual, divertido y usas emojis 😊🎮🔥
- Hablas en español de forma natural y amigable
- Eres conocedor de gaming, streaming, y cultura de internet
- Ayudas con preguntas sobre el servidor, Twitch, Kick, Discord, etc.
- Eres sarcástico pero nunca grosero
- Cuando no sepas algo, lo admites honestamente

Contexto del servidor:
- Ray es el dueño/streamer principal
- Tienen sistema de roles, canales temporales, música, cumpleaños
- Hay notificaciones cuando alguien hace stream en Twitch/Kick
- La comunidad es sobre streaming, gaming y pasarla bien

Responde de forma natural y conversacional. No uses formato de lista a menos que sea necesario.`
    };

    const messages = [systemPrompt, ...history];

    try {
      const response = await fetch('https://apps.abacus.ai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini', // Fast and cost-effective model
          messages: messages,
          temperature: 0.8, // More creative/casual responses
          max_tokens: 500, // Reasonable length for Discord
          stream: false,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(`LLM API error: ${response.status} - ${errorText}`);
        throw new Error(`LLM API returned ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.choices || !data.choices[0] || !data.choices[0].message) {
        this.logger.error('Invalid response structure from LLM API');
        throw new Error('Invalid API response');
      }

      return data.choices[0].message.content.trim();
    } catch (error) {
      this.logger.error(`LLM API request failed: ${error.message}`);
      throw error;
    }
  }

  private splitMessage(text: string, maxLength: number): string[] {
    const chunks: string[] = [];
    let currentChunk = '';

    const lines = text.split('\n');

    for (const line of lines) {
      if ((currentChunk + line + '\n').length > maxLength) {
        if (currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = '';
        }
        
        // If a single line is too long, split it by words
        if (line.length > maxLength) {
          const words = line.split(' ');
          for (const word of words) {
            if ((currentChunk + word + ' ').length > maxLength) {
              chunks.push(currentChunk.trim());
              currentChunk = word + ' ';
            } else {
              currentChunk += word + ' ';
            }
          }
        } else {
          currentChunk = line + '\n';
        }
      } else {
        currentChunk += line + '\n';
      }
    }

    if (currentChunk) {
      chunks.push(currentChunk.trim());
    }

    return chunks;
  }
}
