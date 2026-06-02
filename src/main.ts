import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { McpService } from './mcp/mcp.service';

async function bootstrap() {
  const isMcpMode = process.env.MCP_MODE === 'stdio';

  if (isMcpMode) {
    // Modo stdio para Claude Code / clientes MCP
    const app = await NestFactory.createApplicationContext(AppModule);
    const mcp = app.get(McpService);
    await mcp.conectarStdio();
    return;
  }

  // Modo HTTP padrão (API Keys + ferramentas REST)
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  await app.listen(process.env.PORT ?? 3001);
  console.log(`Jota Caixa MCP rodando na porta ${process.env.PORT ?? 3001}`);
}

bootstrap();
