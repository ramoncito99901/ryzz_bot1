import { Injectable, Logger } from '@nestjs/common';
import {
  Client,
  TextChannel,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  ActionRowBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ModalSubmitInteraction,
  ChatInputCommandInteraction,
} from 'discord.js';

@Injectable()
export class AnnouncementService {
  private readonly logger = new Logger(AnnouncementService.name);

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      // Comando para abrir modal de aviso
      if (interaction.isChatInputCommand() && interaction.commandName === 'aviso') {
        await this.handleAnnouncementCommand(interaction);
      }

      // Modal de aviso enviado
      if (interaction.isModalSubmit() && interaction.customId === 'announcement_modal') {
        await this.handleAnnouncementModal(interaction);
      }
    });

    this.logger.log('📢 Announcement service initialized');
  }

  private async handleAnnouncementCommand(interaction: ChatInputCommandInteraction) {
    // Verificar permisos de administrador
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: '❌ Solo los administradores pueden enviar avisos.',
        ephemeral: true,
      });
      return;
    }

    const modal = new ModalBuilder()
      .setCustomId('announcement_modal')
      .setTitle('📢 Crear Aviso');

    const titleInput = new TextInputBuilder()
      .setCustomId('announcement_title')
      .setLabel('Título del Aviso')
      .setPlaceholder('Ej: ¡Nuevo Stream esta noche!')
      .setStyle(TextInputStyle.Short)
      .setRequired(true)
      .setMaxLength(100);

    const contentInput = new TextInputBuilder()
      .setCustomId('announcement_content')
      .setLabel('Contenido del Aviso')
      .setPlaceholder('Escribe el mensaje del aviso aquí...')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(2000);

    const channelInput = new TextInputBuilder()
      .setCustomId('announcement_channel')
      .setLabel('ID del Canal (opcional, deja vacío para aquí)')
      .setPlaceholder('Ej: 1234567890123456789')
      .setStyle(TextInputStyle.Short)
      .setRequired(false);

    const colorInput = new TextInputBuilder()
      .setCustomId('announcement_color')
      .setLabel('Color (rojo, verde, azul, morado, naranja)')
      .setPlaceholder('morado')
      .setStyle(TextInputStyle.Short)
      .setRequired(false);

    const mentionInput = new TextInputBuilder()
      .setCustomId('announcement_mention')
      .setLabel('Mención (@everyone, @here, o ninguno)')
      .setPlaceholder('@everyone')
      .setStyle(TextInputStyle.Short)
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(contentInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(channelInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(colorInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(mentionInput),
    );

    await interaction.showModal(modal);
  }

  private async handleAnnouncementModal(interaction: ModalSubmitInteraction) {
    const title = interaction.fields.getTextInputValue('announcement_title');
    const content = interaction.fields.getTextInputValue('announcement_content');
    const channelId = interaction.fields.getTextInputValue('announcement_channel');
    const colorName = interaction.fields.getTextInputValue('announcement_color').toLowerCase() || 'morado';
    const mention = interaction.fields.getTextInputValue('announcement_mention') || '';

    // Mapeo de colores
    const colors: Record<string, number> = {
      'rojo': 0xFF0000,
      'verde': 0x00FF00,
      'azul': 0x0099FF,
      'morado': 0x9B59B6,
      'naranja': 0xFF9900,
      'cyan': 0x00FFFF,
      'rosa': 0xFF69B4,
      'amarillo': 0xFFFF00,
    };

    const color = colors[colorName] || 0x9B59B6; // Morado por defecto

    // Determinar el canal
    let targetChannel: TextChannel;
    if (channelId && channelId.trim()) {
      const channel = interaction.guild?.channels.cache.get(channelId.trim());
      if (!channel || channel.type !== ChannelType.GuildText) {
        await interaction.reply({
          content: '❌ No se encontró el canal especificado o no es un canal de texto.',
          ephemeral: true,
        });
        return;
      }
      targetChannel = channel as TextChannel;
    } else {
      targetChannel = interaction.channel as TextChannel;
    }

    // Crear el embed del aviso
    const embed = new EmbedBuilder()
      .setTitle(`📢 ${title}`)
      .setDescription(content)
      .setColor(color)
      .setFooter({
        text: `Aviso publicado por ${interaction.user.username}`,
        iconURL: interaction.user.displayAvatarURL(),
      })
      .setTimestamp();

    try {
      // Enviar mención si existe
      let messageContent = '';
      if (mention === '@everyone') {
        messageContent = '@everyone';
      } else if (mention === '@here') {
        messageContent = '@here';
      }

      await targetChannel.send({
        content: messageContent || undefined,
        embeds: [embed],
      });

      await interaction.reply({
        content: `✅ Aviso enviado exitosamente en ${targetChannel}`,
        ephemeral: true,
      });

      this.logger.log(`Announcement sent by ${interaction.user.tag} in #${targetChannel.name}`);
    } catch (error) {
      this.logger.error('Error sending announcement:', error);
      await interaction.reply({
        content: '❌ Error al enviar el aviso. Verifica que el bot tenga permisos en ese canal.',
        ephemeral: true,
      });
    }
  }
}
