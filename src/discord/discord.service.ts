import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { WelcomeService } from './services/welcome.service';
import { BirthdayService } from './services/birthday.service';
import { VerificationService } from './services/verification.service';
import { RoleService } from './services/role.service';
import { StreamingService } from './services/streaming.service';
import { TempChannelService } from './services/temp-channel.service';
import { MessageLogService } from './services/message-log.service';
import { AnnouncementService } from './services/announcement.service';
import { GameRolesService } from './services/game-roles.service';
import { MusicService } from './services/music.service';
import { AIChatService } from './services/ai-chat.service';
import { WarningService } from './services/warning.service';
import { GiveawayService } from './services/giveaway.service';
import { SuggestionService } from './services/suggestion.service';
import { musicCommands } from './commands/music.commands';

@Injectable()
export class DiscordService implements OnModuleInit {
  private readonly logger = new Logger(DiscordService.name);
  public client: Client;

  constructor(
    private configService: ConfigService,
    private welcomeService: WelcomeService,
    private birthdayService: BirthdayService,
    private verificationService: VerificationService,
    private roleService: RoleService,
    private streamingService: StreamingService,
    private tempChannelService: TempChannelService,
    private messageLogService: MessageLogService,
    private announcementService: AnnouncementService,
    private gameRolesService: GameRolesService,
    private musicService: MusicService,
    private aiChatService: AIChatService,
    private warningService: WarningService,
    private giveawayService: GiveawayService,
    private suggestionService: SuggestionService,
  ) {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildPresences,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.DirectMessages,
      ],
      partials: [Partials.Message, Partials.Channel],
    });
  }

  async onModuleInit() {
    this.setupEventHandlers();
    await this.login();
  }

  private setupEventHandlers() {
    this.client.once('ready', () => {
      this.logger.log(`✅ Bot logged in as ${this.client.user?.tag}`);
      this.logger.log(`🤖 Bot is ready and serving ${this.client.guilds.cache.size} guilds`);
    });

    this.client.on('error', (error) => {
      this.logger.error('Discord client error:', error);
    });

    // Reconnection logic
    this.client.on('disconnect', () => {
      this.logger.warn('Bot disconnected, attempting to reconnect...');
    });

    // Setup service event handlers
    this.welcomeService.setup(this.client);
    this.birthdayService.setup(this.client);
    this.verificationService.setup(this.client);
    this.roleService.setup(this.client);
    this.streamingService.setup(this.client);
    this.tempChannelService.setup(this.client);
    this.messageLogService.setup(this.client);
    this.announcementService.setup(this.client);
    this.gameRolesService.setup(this.client);
    this.aiChatService.setup(this.client);
    this.warningService.setup(this.client);
    this.giveawayService.setup(this.client);
    this.suggestionService.setup(this.client);

    // Setup music commands
    this.setupMusicCommands();
  }

  private setupMusicCommands() {
    this.client.on('interactionCreate', async (interaction) => {
      if (!interaction.isChatInputCommand()) return;

      const command = musicCommands.find(
        (cmd) => cmd.data.name === interaction.commandName,
      );

      if (command) {
        try {
          await command.execute(interaction, this.musicService);
        } catch (error) {
          this.logger.error(`Error executing music command ${interaction.commandName}:`, error);
          
          const reply = {
            content: '❌ Hubo un error al ejecutar este comando.',
            ephemeral: true,
          };

          if (interaction.replied || interaction.deferred) {
            await interaction.followUp(reply);
          } else {
            await interaction.reply(reply);
          }
        }
      }
    });
  }

  private async login() {
    const token = this.configService.get<string>('DISCORD_BOT_TOKEN');
    if (!token) {
      throw new Error('DISCORD_BOT_TOKEN is not defined in environment variables');
    }

    try {
      await this.client.login(token);
    } catch (error) {
      this.logger.error('Failed to login to Discord:', error);
      throw error;
    }
  }

  getClient(): Client {
    return this.client;
  }
}
