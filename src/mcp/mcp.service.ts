import { Injectable } from '@nestjs/common';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { SupabaseService } from '../supabase/supabase.service';
import {
  financeiroToolDefinitions,
  executarFinanceiroTool,
} from './tools/financeiro.tools';

@Injectable()
export class McpService {
  private server: Server;

  constructor(private supabase: SupabaseService) {
    this.server = new Server(
      { name: 'jota-caixa-mcp', version: '1.0.0' },
      { capabilities: { tools: {} } },
    );

    this.registrarHandlers();
  }

  private registrarHandlers() {
    this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: [...financeiroToolDefinitions],
    }));

    this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const { name, arguments: args } = request.params;
      const toolArgs = (args ?? {}) as Record<string, any>;

      const resultado =
        (await executarFinanceiroTool(name, toolArgs, this.supabase.client)) ??
        null;

      if (resultado === null) {
        return {
          content: [{ type: 'text', text: `Tool desconhecida: ${name}` }],
          isError: true,
        };
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(resultado, null, 2) }],
      };
    });
  }

  async conectarStdio() {
    const transport = new StdioServerTransport();
    await this.server.connect(transport);
  }
}
