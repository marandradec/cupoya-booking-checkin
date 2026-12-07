# //APORTE: MORA
# Servicio de tickets (Ruby/Sinatra): emite y verifica la firma HMAC de los códigos QR.
# Solo la API Core debe llamarlo: exige un token de servicio y se publica en 127.0.0.1.
require "sinatra/base"
require "json"
require "digest"
require "time"
require_relative "lib/firmador_tickets"

module CupoYa
  class ServicioTickets < Sinatra::Base
    TAMANO_MAXIMO_CUERPO = 4096
    ID_MAXIMO = 2_147_483_647

    set :show_exceptions, false
    set :raise_errors, false
    set :dump_errors, false
    set :firmador, nil
    set :token_servicio, nil

    def self.configurar(firmador:, token_servicio:)
      if token_servicio.to_s.bytesize < 32 || token_servicio.downcase.include?("cambia_esto")
        raise ArgumentError, "TOKEN_SERVICIO_TICKETS debe ser aleatorio y de al menos 32 caracteres"
      end

      set :firmador, firmador
      set :token_servicio, token_servicio
    end

    before do
      content_type :json
      headers "X-Content-Type-Options" => "nosniff", "Cache-Control" => "no-store"
      exigir_token_de_servicio unless request.path_info == "/salud"
    end

    get "/salud" do
      { estado: "ok" }.to_json
    end

    # Emite un código firmado para un evento. No guarda nada.
    post "/tickets" do
      datos = leer_json
      evento_id = entero_positivo(datos["evento_id"], "evento_id")

      status 201
      {
        codigo: settings.firmador.emitir(evento_id),
        evento_id: evento_id,
        emitido_en: Time.now.utc.iso8601
      }.to_json
    end

    # Verifica ÚNICAMENTE la firma HMAC. El resultado "valido: true" no implica que el
    # ticket no esté usado o anulado: eso lo comprueba la API Core en PostgreSQL.
    post "/tickets/validate" do
      datos = leer_json
      evento_id = entero_positivo(datos["evento_id"], "evento_id")
      codigo = datos["codigo"]
      unless codigo.is_a?(String) && !codigo.empty? && codigo.length <= 64
        responder_error(400, "solicitud_invalida", "El campo 'codigo' es obligatorio (texto de hasta 64 caracteres).")
      end

      resultado = settings.firmador.validar(codigo, evento_id)
      cuerpo = { valido: resultado.valido }
      if resultado.valido
        cuerpo[:codigo_normalizado] = resultado.codigo_normalizado
      else
        cuerpo[:motivo] = resultado.motivo
      end
      cuerpo.to_json
    end

    not_found do
      content_type :json
      { error: { codigo: "no_encontrado", mensaje: "Ruta no encontrada." } }.to_json
    end

    error do
      # Nunca se devuelve el detalle de la excepción al cliente.
      $stderr.puts "[tickets] error interno: #{env['sinatra.error'].class}"
      content_type :json
      status 500
      { error: { codigo: "error_interno", mensaje: "Error interno del servicio de tickets." } }.to_json
    end

    helpers do
      def responder_error(estado, codigo, mensaje)
        halt estado, { error: { codigo: codigo, mensaje: mensaje } }.to_json
      end

      def exigir_token_de_servicio
        enviado = request.env["HTTP_AUTHORIZATION"].to_s.sub(/\ABearer\s+/i, "")
        esperado = settings.token_servicio.to_s
        # Se comparan los hashes para que ni el contenido ni la longitud filtren por temporización.
        coincide = Rack::Utils.secure_compare(Digest::SHA256.hexdigest(enviado), Digest::SHA256.hexdigest(esperado))
        responder_error(401, "no_autorizado", "Token de servicio inválido.") unless coincide
      end

      def leer_json
        unless request.media_type == "application/json"
          responder_error(415, "tipo_no_soportado", "El contenido debe enviarse como application/json.")
        end
        if request.content_length.to_i > TAMANO_MAXIMO_CUERPO
          responder_error(413, "cuerpo_demasiado_grande", "La solicitud excede el tamaño permitido.")
        end

        cuerpo = request.body.read(TAMANO_MAXIMO_CUERPO + 1).to_s
        responder_error(413, "cuerpo_demasiado_grande", "La solicitud excede el tamaño permitido.") if cuerpo.bytesize > TAMANO_MAXIMO_CUERPO

        datos = JSON.parse(cuerpo)
        responder_error(400, "solicitud_invalida", "El cuerpo debe ser un objeto JSON.") unless datos.is_a?(Hash)
        datos
      rescue JSON::ParserError
        responder_error(400, "solicitud_invalida", "El cuerpo no es un JSON válido.")
      end

      def entero_positivo(valor, nombre)
        # Se rechazan cadenas, decimales y booleanos: solo enteros reales.
        unless valor.is_a?(Integer) && valor >= 1 && valor <= ID_MAXIMO
          responder_error(400, "solicitud_invalida", "El campo '#{nombre}' debe ser un entero positivo.")
        end
        valor
      end
    end
  end
end
