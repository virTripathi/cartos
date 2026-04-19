import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  app.enableShutdownHooks()

  const port = Number(process.env.PORT ?? 3001)
  await app.listen(port)
  console.log(`event-engine listening on :${port}`)
}

bootstrap().catch((err) => {
  console.error(err)
  process.exit(1)
})
