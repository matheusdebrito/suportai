import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {FastifyRequest} from 'fastify';
import {logTurnTelemetry} from './telemetry.js';

test('SA-model: completed turn telemetry logs the configured chat model',()=>{
 const entries:{payload:unknown;message:string}[]=[];
 const request={log:{info:(payload:unknown,message:string)=>entries.push({payload,message})}} as unknown as FastifyRequest;
 logTurnTelemetry(request,{
  requestId:'request-synthetic',conversationId:'conversation-synthetic',userId:'user-synthetic',
  timestamp:'2026-11-30T00:00:00.000Z',latencyMs:12,httpStatus:200,chatModel:'gpt-6-luna'
 });
 assert.equal(entries.length,1);
 assert.equal(entries[0].message,'Turn completed');
 const telemetry=(entries[0].payload as {telemetry:{chatModel?:string}}).telemetry;
 assert.equal(telemetry.chatModel,'gpt-6-luna');
});
