import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  VoiceState,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class TempChannelService {
  private readonly logger = new Logger(TempChannelService.name);
  private client: Client;

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  setup(client: Client) {
    this.client = client;
    client.on('voiceStateUpdate', async (oldState: VoiceState, newState: VoiceState) => {
      await this.handleVoiceStateUpdate(oldState, newState);
    });

    client.on('interactionCreate', async (interaction) => {
      if (interaction.isButton() && interaction.customId.startsWith('temp_rename_')) {
        await this.handleRenameButton(interaction);
      }

      if (interaction.isButton() && interaction.customId.startsWith('temp_privacy_')) {
        await this.handlePrivacyButton(interaction);
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('rename_modal_')) {
        await this.handleRenameModal(interaction);
      }

      if (interaction.isModalSubmit() && interaction.customId.startsWith('privacy_modal_')) {
        await this.handlePrivacyModal(interaction);
      }
    });

    this.logger.log('✅ Temporary channel service initialized');
  }

  private async handleVoiceStateUpdate(oldState: VoiceState, newState: VoiceState) {
    try {
      const createChannelId = this.configService.get<string>('CREATE_TEMP_CHANNEL_ID');

      // Log all voice state changes for debugging
      if (newState.channelId) {
        this.logger.log(`🔊 User ${newState.member?.user.username} joined channel ${newState.channelId}`);
        this.logger.log(`🔍 Trigger channel ID: ${createChannelId}`);
        this.logger.log(`🔍 Match: ${newState.channelId === createChannelId}`);
      }

      // User joined the create temp channel trigger
      if (newState.channelId === createChannelId && newState.member) {
        this.logger.log('✅ Trigger detected! Creating temp channel...');
        // Crear el canal inmediatamente sin preguntar
        await this.createTempChannelDirectly(newState);
      }

      // Check if a temp channel became empty
      if (oldState.channel && oldState.channel.members.size === 0 && oldState.channelId) {
        this.logger.log(`📭 Channel ${oldState.channelId} is empty, checking if temp channel...`);
        await this.deleteTempChannelIfEmpty(oldState.channelId);
      }
    } catch (error) {
      this.logger.error(`❌ Error handling voice state update: ${error.message}`);
      this.logger.error(`Stack: ${error.stack}`);
    }
  }

  private async createTempChannelDirectly(state: VoiceState) {
    try {
      const member = state.member;
      const guild = state.guild;

      if (!member || !state.channel) {
        return;
      }

      this.logger.log(`Creating temp channel for ${member.user.username}`);

      // Crear canal con nombre por defecto
      const defaultName = `Canal de ${member.user.username}`;
      
      const permissionOverwrites: any[] = [
        {
          id: member.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.Connect,
            PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.MoveMembers,
          ],
        },
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect],
        },
      ];

      this.logger.log('Creating Discord voice channel...');
      const tempVoiceChannel = await guild.channels.create({
        name: `🎤 ${defaultName}`,
        type: ChannelType.GuildVoice,
        parent: state.channel.parent,
        permissionOverwrites,
      });

      this.logger.log(`Voice channel created: ${tempVoiceChannel.id}`);

      // Crear canal de texto asociado
      this.logger.log('Creating associated text channel...');
      const tempTextChannel = await guild.channels.create({
        name: `💬 ${defaultName}`,
        type: ChannelType.GuildText,
        parent: state.channel.parent,
        permissionOverwrites,
      });

      this.logger.log(`Text channel created: ${tempTextChannel.id}`);

      // Save to database (guardamos ambos IDs)
      this.logger.log('Saving to database...');
      await this.prisma.temporarychannels.create({
        data: {
          channelid: tempVoiceChannel.id,
          ownerid: member.id,
          textchannelid: tempTextChannel.id,
        },
      });
      this.logger.log('Saved to database');

      // Move member to the new channel
      this.logger.log('Moving member to new voice channel...');
      await member.voice.setChannel(tempVoiceChannel);
      this.logger.log('Member moved');

      // Enviar mensaje con botones de configuración al canal de texto asociado
      await this.sendConfigurationMessage(guild, member, tempVoiceChannel, tempTextChannel);

      this.logger.log(`✅ Created temp channels "${defaultName}" (voice + text) for ${member.user.username}`);
    } catch (error) {
      this.logger.error(`❌ Error creating temp channel directly: ${error.message}`);
      this.logger.error(`Error stack: ${error.stack}`);
    }
  }

  private async sendConfigurationMessage(guild: any, member: any, tempVoiceChannel: any, tempTextChannel: any) {
    try {
      this.logger.log(`Sending configuration message to ${tempTextChannel.name} (${tempTextChannel.id})`);

      const embed = {
        color: 0x00AE86,
        title: '🎤 Canal Temporal Creado',
        description: 
          `¡Bienvenido a tu canal temporal! **${tempVoiceChannel.name}**\n\n` +
          `Usa los botones de abajo para configurar tu canal de voz:`,
        fields: [
          {
            name: '📝 Cambiar Nombre',
            value: 'Personaliza el nombre de tus canales',
            inline: true,
          },
          {
            name: '🔒 Cambiar Privacidad',
            value: 'Haz los canales privados o públicos',
            inline: true,
          },
        ],
        footer: {
          text: 'Este canal y el de voz se eliminarán automáticamente cuando no haya nadie',
        },
      };

      const renameButton = new ButtonBuilder()
        .setCustomId(`temp_rename_${tempVoiceChannel.id}_${member.id}`)
        .setLabel('📝 Cambiar Nombre')
        .setStyle(ButtonStyle.Primary);

      const privacyButton = new ButtonBuilder()
        .setCustomId(`temp_privacy_${tempVoiceChannel.id}_${member.id}`)
        .setLabel('🔒 Cambiar Privacidad')
        .setStyle(ButtonStyle.Secondary);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(renameButton, privacyButton);

      await tempTextChannel.send({
        content: `<@${member.id}>`,
        embeds: [embed],
        components: [row],
      });

      this.logger.log('✅ Sent configuration message to associated text channel');
    } catch (error) {
      this.logger.error(`Could not send configuration message: ${error.message}`);
    }
  }

  private async handleRenameButton(interaction: any) {
    try {
      const [, , channelId, ownerId] = interaction.customId.split('_');

      // Verificar que el usuario es el dueño del canal
      if (interaction.user.id !== ownerId) {
        await interaction.reply({
          content: '❌ Solo el creador del canal puede cambiar su nombre.',
          ephemeral: true,
        });
        return;
      }

      const modal = new ModalBuilder()
        .setCustomId(`rename_modal_${channelId}`)
        .setTitle('Cambiar Nombre del Canal');

      const channelNameInput = new TextInputBuilder()
        .setCustomId('channel_name')
        .setLabel('Nuevo nombre del canal')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Mi canal privado')
        .setRequired(true)
        .setMaxLength(100);

      const row = new ActionRowBuilder<TextInputBuilder>().addComponents(channelNameInput);
      modal.addComponents(row);

      await interaction.showModal(modal);
    } catch (error) {
      this.logger.error(`Error showing rename modal: ${error.message}`);
    }
  }

  private async handlePrivacyButton(interaction: any) {
    try {
      const [, , channelId, ownerId] = interaction.customId.split('_');

      // Verificar que el usuario es el dueño del canal
      if (interaction.user.id !== ownerId) {
        await interaction.reply({
          content: '❌ Solo el creador del canal puede cambiar su privacidad.',
          ephemeral: true,
        });
        return;
      }

      const modal = new ModalBuilder()
        .setCustomId(`privacy_modal_${channelId}`)
        .setTitle('Cambiar Privacidad del Canal');

      const privacyInput = new TextInputBuilder()
        .setCustomId('channel_privacy')
        .setLabel('¿Privado o Público?')
        .setStyle(TextInputStyle.Short)
        .setPlaceholder('Escribe: privado o publico')
        .setRequired(true)
        .setMaxLength(10);

      const row = new ActionRowBuilder<TextInputBuilder>().addComponents(privacyInput);
      modal.addComponents(row);

      await interaction.showModal(modal);
    } catch (error) {
      this.logger.error(`Error showing privacy modal: ${error.message}`);
    }
  }

  private async handleRenameModal(interaction: any) {
    try {
      const channelId = interaction.customId.split('_')[2];
      const newName = interaction.fields.getTextInputValue('channel_name');

      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;
      const voiceChannel = guild.channels.cache.get(channelId);

      if (!voiceChannel) {
        await interaction.editReply({
          content: '❌ No se pudo encontrar el canal de voz.',
        });
        return;
      }

      // Cambiar nombre del canal de voz
      await voiceChannel.setName(`🎤 ${newName}`);
      this.logger.log(`Voice channel ${channelId} renamed to "${newName}"`);

      // Buscar y cambiar nombre del canal de texto asociado
      const tempChannel = await this.prisma.temporarychannels.findUnique({
        where: { channelid: channelId },
      });

      if (tempChannel?.textchannelid) {
        const textChannel = guild.channels.cache.get(tempChannel.textchannelid);
        if (textChannel) {
          await textChannel.setName(`💬 ${newName}`);
          this.logger.log(`Text channel ${tempChannel.textchannelid} renamed to "${newName}"`);
        }
      }

      await interaction.editReply({
        content: `✅ Nombre cambiado a: **${newName}** (tanto el canal de voz como el de texto)`,
      });
    } catch (error) {
      this.logger.error(`Error renaming channel: ${error.message}`);
      try {
        await interaction.editReply({
          content: '❌ Ocurrió un error al cambiar el nombre del canal.',
        });
      } catch {}
    }
  }

  private async handlePrivacyModal(interaction: any) {
    try {
      const channelId = interaction.customId.split('_')[2];
      const privacy = interaction.fields.getTextInputValue('channel_privacy').toLowerCase();
      const isPrivate = privacy.includes('privado');

      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;
      const voiceChannel = guild.channels.cache.get(channelId);

      if (!voiceChannel) {
        await interaction.editReply({
          content: '❌ No se pudo encontrar el canal de voz.',
        });
        return;
      }

      // Actualizar permisos del canal de voz
      if (isPrivate) {
        await voiceChannel.permissionOverwrites.edit(guild.roles.everyone, {
          ViewChannel: false,
          Connect: false,
        });
      } else {
        await voiceChannel.permissionOverwrites.edit(guild.roles.everyone, {
          ViewChannel: true,
          Connect: true,
        });
      }

      this.logger.log(`Voice channel ${channelId} privacy changed to ${isPrivate ? 'private' : 'public'}`);

      // Actualizar permisos del canal de texto asociado
      const tempChannel = await this.prisma.temporarychannels.findUnique({
        where: { channelid: channelId },
      });

      if (tempChannel?.textchannelid) {
        const textChannel = guild.channels.cache.get(tempChannel.textchannelid);
        if (textChannel) {
          if (isPrivate) {
            await textChannel.permissionOverwrites.edit(guild.roles.everyone, {
              ViewChannel: false,
            });
          } else {
            await textChannel.permissionOverwrites.edit(guild.roles.everyone, {
              ViewChannel: true,
            });
          }
          this.logger.log(`Text channel ${tempChannel.textchannelid} privacy changed to ${isPrivate ? 'private' : 'public'}`);
        }
      }

      await interaction.editReply({
        content: `✅ Canales ahora son: **${isPrivate ? 'Privados 🔒' : 'Públicos 🌍'}** (tanto voz como texto)`,
      });
    } catch (error) {
      this.logger.error(`Error changing channel privacy: ${error.message}`);
      try {
        await interaction.editReply({
          content: '❌ Ocurrió un error al cambiar la privacidad del canal.',
        });
      } catch {}
    }
  }

  private async deleteTempChannelIfEmpty(channelId: string) {
    try {
      const tempChannel = await this.prisma.temporarychannels.findUnique({
        where: { channelid: channelId },
      });

      if (tempChannel) {
        // Delete from database
        await this.prisma.temporarychannels.delete({
          where: { channelid: channelId },
        });

        this.logger.log(`✅ Deleted temp channel ${channelId} from database`);

        // Delete the Discord voice channel
        try {
          const voiceChannel = await this.client.channels.fetch(channelId);
          if (voiceChannel) {
            await voiceChannel.delete();
            this.logger.log(`✅ Deleted Discord voice channel ${channelId} physically`);
          }
        } catch (discordError) {
          this.logger.warn(`Could not delete Discord voice channel ${channelId}: ${discordError.message}`);
        }

        // Delete the associated text channel if exists
        if (tempChannel.textchannelid) {
          try {
            const textChannel = await this.client.channels.fetch(tempChannel.textchannelid);
            if (textChannel) {
              await textChannel.delete();
              this.logger.log(`✅ Deleted Discord text channel ${tempChannel.textchannelid} physically`);
            }
          } catch (discordError) {
            this.logger.warn(`Could not delete Discord text channel ${tempChannel.textchannelid}: ${discordError.message}`);
          }
        }
      }
    } catch (error) {
      // Channel might already be deleted
      this.logger.warn(`Could not delete temp channel ${channelId}: ${error.message}`);
    }
  }
}
