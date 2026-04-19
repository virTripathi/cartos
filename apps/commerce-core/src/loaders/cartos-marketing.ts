import { bootstrapCartosMarketing } from '../cartos/bootstrap'

type LoaderArgs = {
  container: { resolve: (key: string) => unknown }
}

export default async function cartosMarketingLoader({ container }: LoaderArgs): Promise<void> {
  const logger = container.resolve('logger') as { info: (msg: string) => void; warn: (msg: string) => void }
  await bootstrapCartosMarketing(logger)
}
