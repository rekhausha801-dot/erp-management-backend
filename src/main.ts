import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { createGlobalValidationPipe } from './common/pipes/validation.pipe';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const apiPrefix = configService.get<string>('apiPrefix') ?? 'api/v1';
  const port = configService.get<number>('port') ?? 5000;

  app.use(json({ limit: '15mb' }));
  app.use(urlencoded({ extended: true, limit: '15mb' }));
  app.enableCors();
  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(createGlobalValidationPipe());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ERP Management Backend API')
    .setDescription(
      'Multi-Company ERP Management REST API with Separate Sales & Service Modules',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: 'x-company-id', in: 'header' },
      'x-company-id',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  try {
    await app.listen(port);
    logger.log(`ERP Backend running on http://localhost:${port}/${apiPrefix}`);
    logger.log(`Swagger docs available at http://localhost:${port}/api/docs`);
  } catch (error: any) {
    if (error.code === 'EADDRINUSE') {
      logger.warn(`Port ${port} is in use. Retrying on port 5001...`);
      await app.listen(5001);
      logger.log(`ERP Backend running on http://localhost:5001/${apiPrefix}`);
      logger.log(`Swagger docs available at http://localhost:5001/api/docs`);
    } else {
      throw error;
    }
  }
}

bootstrap();
