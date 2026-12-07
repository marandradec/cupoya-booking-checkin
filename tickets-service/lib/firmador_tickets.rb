# //APORTE: MORA
# Generación y verificación de códigos de ticket firmados con HMAC-SHA256.
#
# El servicio NO guarda estado: la validez de un código se comprueba únicamente
# recalculando su firma con el secreto. La API Core (FastAPI) es quien guarda el
# ticket en PostgreSQL y comprueba si está usado o anulado.
#
# Formato del código:  CY-XXXX-XXXX-YYYY-YYYY
#   XXXX-XXXX  identificador aleatorio de 8 caracteres (CSPRNG)
#   YYYY-YYYY  firma: primeros 8 caracteres del HMAC(evento_id | identificador)
# El alfabeto excluye I, L, O y U para que se pueda digitar a mano sin confusiones.
require "openssl"
require "securerandom"

module CupoYa
  class FirmadorTickets
    ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ".freeze # 32 símbolos
    PREFIJO = "CY".freeze
    LONGITUD_IDENTIFICADOR = 8
    LONGITUD_FIRMA = 8
    LONGITUD_MINIMA_SECRETO = 32
    CONTEXTO_FIRMA = "cupoya:ticket:v1".freeze
    PATRON_CODIGO = /\ACY[0-9A-HJKMNP-TV-Z]{16}\z/

    Resultado = Struct.new(:valido, :codigo_normalizado, :motivo, keyword_init: true)

    def initialize(secreto:)
      if secreto.nil? || secreto.bytesize < LONGITUD_MINIMA_SECRETO
        raise ArgumentError, "El secreto HMAC debe tener al menos #{LONGITUD_MINIMA_SECRETO} caracteres"
      end
      if secreto.downcase.include?("cambia_esto")
        raise ArgumentError, "El secreto HMAC sigue siendo el valor de ejemplo: genera uno propio"
      end

      @secreto = secreto.dup.freeze
    end

    # Emite un código nuevo ligado a un evento.
    def emitir(evento_id)
      identificador = Array.new(LONGITUD_IDENTIFICADOR) { ALFABETO[SecureRandom.random_number(ALFABETO.length)] }.join
      formatear(identificador + calcular_firma(evento_id, identificador))
    end

    # Verifica únicamente la firma. No consulta si el ticket fue usado o anulado.
    def validar(codigo, evento_id)
      normalizado = normalizar(codigo)
      return Resultado.new(valido: false, motivo: "formato_invalido") unless normalizado.match?(PATRON_CODIGO)

      cuerpo = normalizado[PREFIJO.length..]
      identificador = cuerpo[0, LONGITUD_IDENTIFICADOR]
      firma_recibida = cuerpo[LONGITUD_IDENTIFICADOR, LONGITUD_FIRMA]
      firma_esperada = calcular_firma(evento_id, identificador)

      # Comparación en tiempo constante para no filtrar información por temporización.
      if OpenSSL.fixed_length_secure_compare(firma_recibida, firma_esperada)
        Resultado.new(valido: true, codigo_normalizado: formatear(cuerpo))
      else
        Resultado.new(valido: false, motivo: "firma_invalida")
      end
    end

    # Tolera minúsculas, espacios y guiones faltantes; corrige confusiones típicas (O→0, I/L→1).
    def normalizar(codigo)
      codigo.to_s.upcase.gsub(/[^0-9A-Z]/, "").tr("OIL", "011")
    end

    private

    def calcular_firma(evento_id, identificador)
      mensaje = "#{CONTEXTO_FIRMA}|#{Integer(evento_id)}|#{identificador}"
      resumen = OpenSSL::HMAC.digest("SHA256", @secreto, mensaje)
      # 256 es múltiplo de 32, así que "byte % 32" no introduce sesgo.
      resumen.bytes.first(LONGITUD_FIRMA).map { |byte| ALFABETO[byte % ALFABETO.length] }.join
    end

    def formatear(cuerpo)
      "#{PREFIJO}-" + cuerpo.scan(/.{1,4}/).join("-")
    end
  end
end
