import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  Client,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  TextChannel,
} from 'discord.js';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(private configService: ConfigService) {}

  setup(client: Client) {
    client.on('interactionCreate', async (interaction) => {
      // Log ALL interactions for debugging
      this.logger.log(`🔍 Interaction received: ${interaction.type} | isButton: ${interaction.isButton()} | customId: ${(interaction as any).customId || 'N/A'}`);
      
      if (interaction.isCommand() && interaction.commandName === 'verificar') {
        this.logger.log('📝 Handling /verificar command');
        await this.sendVerificationMessage(interaction);
      }

      if (interaction.isButton() && interaction.customId === 'verify_button') {
        this.logger.log('🔘 Handling verify_button click');
        await this.handleVerification(interaction);
      }
    });

    this.logger.log('✅ Verification service initialized');
  }

  private async sendVerificationMessage(interaction: any) {
    try {
      // Check if user has admin permissions
      if (!interaction.memberPermissions.has('Administrator')) {
        await interaction.reply({
          content: '❌ Solo los administradores pueden usar este comando.',
          ephemeral: true,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor('#00FF00')
        .setTitle('✅ Verificación del Servidor')
        .setDescription(
          '🔐 **Para poder mirar todos los canales** 🔐\n\n' +
          '👇 **Tienes que picarle al botoncito verde de aquí abajo** 👇\n\n' +
          '🟢 **Tócalo y mira la magia** ✨\n\n' +
          '━━━━━━━━━━━━━━━━━━━\n\n' +
          '*Al verificarte, aceptas seguir las reglas del servidor y mantener un ambiente respetuoso.*'
        )
        .setTimestamp();

      const button = new ButtonBuilder()
        .setCustomId('verify_button')
        .setLabel('✅ Verificarme')
        .setStyle(ButtonStyle.Success);

      const row = new ActionRowBuilder<ButtonBuilder>().addComponents(button);

      await interaction.reply({
        content: '✅ Mensaje de verificación enviado.',
        ephemeral: true,
      });

      await interaction.channel.send({
        embeds: [embed],
        components: [row],
      });

      this.logger.log(`Verification message sent by ${interaction.user.username}`);
    } catch (error) {
      this.logger.error(`Error sending verification message: ${error.message}`);
    }
  }

  private async handleVerification(interaction: any) {
    try {
      await interaction.deferReply({ ephemeral: true });

      const verifiedRoleId = this.configService.get<string>('VERIFIED_ROLE_ID');
      
      this.logger.log(`🔍 Attempting to verify user ${interaction.user.username}`);
      this.logger.log(`🔍 Looking for verified role ID: ${verifiedRoleId}`);
      this.logger.log(`🔍 Guild: ${interaction.guild.name} (${interaction.guild.id})`);
      
      if (!verifiedRoleId) {
        this.logger.error('❌ VERIFIED_ROLE_ID is not configured in .env');
        await interaction.editReply({
          content: '❌ El rol de verificado no está configurado en el servidor. Contacta a un administrador.',
        });
        return;
      }

      // Check if already has the role
      if (interaction.member.roles.cache.has(verifiedRoleId)) {
        this.logger.log(`ℹ️ User ${interaction.user.username} already has the verified role`);
        await interaction.editReply({
          content: '✅ Ya estás verificado.',
        });
        return;
      }

      // Fetch the role from Discord instead of using cache
      let role;
      try {
        this.logger.log(`🔍 Fetching role from Discord API...`);
        role = await interaction.guild.roles.fetch(verifiedRoleId);
        this.logger.log(`✅ Role fetched: ${role ? role.name : 'NULL'}`);
      } catch (fetchError) {
        this.logger.error(`❌ Failed to fetch verified role ${verifiedRoleId}: ${fetchError.message}`);
        this.logger.error(`Stack: ${fetchError.stack}`);
      }

      if (!role) {
        this.logger.error(`❌ Verified role ${verifiedRoleId} not found in guild ${interaction.guild.id}`);
        this.logger.error(`Available roles in guild:`);
        const allRoles = await interaction.guild.roles.fetch();
        allRoles.forEach((r: any) => {
          this.logger.log(`  - ${r.name} (${r.id})`);
        });
        
        await interaction.editReply({
          content: `❌ El rol de verificado (ID: ${verifiedRoleId}) no existe en el servidor. Verifica que el ID sea correcto.`,
        });
        return;
      }

      this.logger.log(`🔍 Attempting to add role "${role.name}" to user...`);
      await interaction.member.roles.add(role);

      await interaction.editReply({
        content: '✅ ¡Has sido verificado exitosamente! Ahora tienes acceso a todos los canales.',
      });

      this.logger.log(`✅ User ${interaction.user.username} verified successfully with role ${role.name}`);
    } catch (error) {
      this.logger.error(`❌ ERROR in verification handler: ${error.message}`);
      this.logger.error(`Stack trace: ${error.stack}`);
      
      try {
        await interaction.editReply({
          content: `❌ Error al verificarte: ${error.message}`,
        });
      } catch (replyError) {
        this.logger.error(`Failed to send error reply: ${replyError.message}`);
      }
    }
  }
}
