import { Injectable, Logger } from '@nestjs/common';
import { Client, GuildMember, EmbedBuilder } from 'discord.js';
import { PrismaService } from '../../prisma.service';

@Injectable()
export class BirthdayService {
  private readonly logger = new Logger(BirthdayService.name);

  constructor(private prisma: PrismaService) {}

  setup(client: Client) {
    client.on('guildMemberAdd', async (member: GuildMember) => {
      await this.askForBirthday(member);
    });

    client.on('interactionCreate', async (interaction) => {
      if (!interaction.isCommand()) return;

      if (interaction.commandName === 'cumpleaños') {
        await this.handleBirthdayCommand(interaction);
      }
    });

    this.logger.log('✅ Birthday service initialized');
  }

  private async askForBirthday(member: GuildMember) {
    try {
      const embed = new EmbedBuilder()
        .setColor('#FF69B4')
        .setTitle('🎂 ¡Cuéntanos tu cumpleaños!')
        .setDescription(
          `Hola ${member.user.username},\n\n` +
          `Me encantaría saber cuándo es tu cumpleaños para felicitarte ese día especial.\n\n` +
          `Usa el comando \`/cumpleaños\` en el servidor seguido de tu fecha en formato DD/MM/AAAA\n\n` +
          `Ejemplo: \`/cumpleaños 25/12/2000\`\n\n` +
          `¡Gracias! 🎉`
        )
        .setTimestamp();

      await member.send({ embeds: [embed] });
      this.logger.log(`Sent birthday request DM to ${member.user.username}`);
    } catch (error) {
      this.logger.error(`Could not send DM to ${member.user.username}: ${error.message}`);
    }
  }

  private async handleBirthdayCommand(interaction: any) {
    try {
      // Defer reply to prevent "Unknown Interaction" timeout
      await interaction.deferReply({ ephemeral: true });

      const dateString = interaction.options.getString('fecha');
      const parts = dateString.split('/');

      if (parts.length !== 3) {
        await interaction.editReply({
          content: '❌ Formato inválido. Usa: DD/MM/AAAA (ejemplo: 25/12/2000)',
        });
        return;
      }

      const day = parseInt(parts[0]);
      const month = parseInt(parts[1]) - 1; // Month is 0-indexed
      const year = parseInt(parts[2]);

      if (isNaN(day) || isNaN(month) || isNaN(year)) {
        await interaction.editReply({
          content: '❌ Fecha inválida. Asegúrate de usar números.',
        });
        return;
      }

      const birthday = new Date(year, month, day);

      // Validate that the date is valid
      if (birthday.getDate() !== day || birthday.getMonth() !== month || birthday.getFullYear() !== year) {
        await interaction.editReply({
          content: '❌ Fecha inválida. Por favor verifica el día y mes.',
        });
        return;
      }

      // Use upsert to create or update the user record
      await this.prisma.users.upsert({
        where: { discordid: interaction.user.id },
        update: { birthday },
        create: { 
          discordid: interaction.user.id,
          username: interaction.user.username,
          birthday,
        },
      });

      await interaction.editReply({
        content: `✅ ¡Tu cumpleaños ha sido guardado! 🎂 (${dateString})`,
      });

      this.logger.log(`Updated birthday for ${interaction.user.username}`);
    } catch (error) {
      this.logger.error(`Error handling birthday command: ${error.message}`);
      
      // Check if we can still respond
      if (interaction.deferred && !interaction.replied) {
        await interaction.editReply({
          content: '❌ Ocurrió un error al guardar tu cumpleaños. Intenta de nuevo.',
        });
      } else if (!interaction.replied) {
        await interaction.reply({
          content: '❌ Ocurrió un error al guardar tu cumpleaños. Intenta de nuevo.',
          ephemeral: true,
        });
      }
    }
  }

  async checkBirthdays(client: Client) {
    try {
      const today = new Date();
      const users = await this.prisma.users.findMany({
        where: {
          birthday: {
            not: null,
          },
        },
      });

      for (const user of users) {
        if (!user.birthday) continue;

        const birthday = new Date(user.birthday);
        if (birthday.getDate() === today.getDate() && birthday.getMonth() === today.getMonth()) {
          try {
            const discordUser = await client.users.fetch(user.discordid);
            const embed = new EmbedBuilder()
              .setColor('#FFD700')
              .setTitle('🎉 ¡FELIZ CUMPLEAÑOS! 🎂')
              .setDescription(
                `¡Feliz cumpleaños, ${discordUser.username}!\n\n` +
                `Espero que tengas un día increíble lleno de alegría y diversión.\n` +
                `¡Que todos tus deseos se hagan realidad! 🎁🎈`
              )
              .setThumbnail(discordUser.displayAvatarURL())
              .setTimestamp();

            await discordUser.send({ embeds: [embed] });
            this.logger.log(`Sent birthday message to ${discordUser.username}`);
          } catch (error) {
            this.logger.error(`Could not send birthday message to user ${user.discordid}: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Error checking birthdays: ${error.message}`);
    }
  }
}
