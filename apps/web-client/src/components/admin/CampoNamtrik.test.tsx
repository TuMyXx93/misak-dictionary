import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CampoNamtrik } from './CampoNamtrik';

describe('CampoNamtrik (R-022, C1.1, C1.3)', () => {
  it('renderiza con atributos lingüísticos y de accesibilidad requeridos', () => {
    render(<CampoNamtrik label="Lema Namtrik" value="Yúsrɵ" />);

    const input = screen.getByLabelText('Lema Namtrik');
    expect(input).toBeInTheDocument();
    expect(input).toHaveAttribute('lang', 'gum');
    expect(input).toHaveAttribute('spellcheck', 'false');
    expect(input).toHaveAttribute('autocapitalize', 'none');
    expect(input).toHaveAttribute('autocorrect', 'off');
  });

  it('normaliza a Unicode NFC en onChange sin perder caracteres', () => {
    const handleChange = vi.fn();
    render(<CampoNamtrik label="Entrada" value="" onChange={handleChange} />);

    const input = screen.getByLabelText('Entrada');
    // 'e' + combining acute accent (NFD)
    const nfdText = 'e\u0301';
    fireEvent.change(input, { target: { value: nfdText } });

    expect(handleChange).toHaveBeenCalledWith('é');
    expect(handleChange.mock.calls[0]?.[0].isWellFormed?.()).not.toBe(false);
  });

  it('preserva el caracter ɵ y diacríticos específicos de Namtrik', () => {
    const handleChange = vi.fn();
    render(<CampoNamtrik label="Lema" value="" onChange={handleChange} />);

    const input = screen.getByLabelText('Lema');
    fireEvent.change(input, { target: { value: 'shɵka' } });

    expect(handleChange).toHaveBeenCalledWith('shɵka');
  });

  it('el botón de inserción rápida de ɵ inserta el fonema en la posición del cursor', () => {
    const handleChange = vi.fn();
    render(<CampoNamtrik label="Lema" value="shka" onChange={handleChange} />);

    const buttonO = screen.getByRole('button', { name: 'Insertar letra minúscula ɵ' });
    expect(buttonO).toBeInTheDocument();

    fireEvent.click(buttonO);

    expect(handleChange).toHaveBeenCalledWith('shkaɵ');
  });

  it('el botón de inserción rápida de Ɵ inserta el fonema en mayúscula', () => {
    const handleChange = vi.fn();
    render(<CampoNamtrik label="Lema" value="ik" onChange={handleChange} />);

    const buttonMayus = screen.getByRole('button', { name: 'Insertar letra mayúscula Ɵ' });
    expect(buttonMayus).toBeInTheDocument();

    fireEvent.click(buttonMayus);

    expect(handleChange).toHaveBeenCalledWith('ikƟ');
  });

  it('los botones de inserción rápida cumplen con el tamaño táctil accesible mínimo', () => {
    render(<CampoNamtrik label="Lema" value="" />);

    const buttonMin = screen.getByRole('button', { name: 'Insertar letra minúscula ɵ' });
    const buttonMayus = screen.getByRole('button', { name: 'Insertar letra mayúscula Ɵ' });

    expect(buttonMin.className).toContain('min-w-[44px]');
    expect(buttonMin.className).toContain('min-h-[44px]');
    expect(buttonMayus.className).toContain('min-w-[44px]');
    expect(buttonMayus.className).toContain('min-h-[44px]');
  });

  it('soporta modo multilínea con textarea', () => {
    render(<CampoNamtrik label="Contexto" multiline rows={4} value="Línea 1" />);

    const textarea = screen.getByLabelText('Contexto');
    expect(textarea.tagName.toLowerCase()).toBe('textarea');
    expect(textarea).toHaveAttribute('rows', '4');
    expect(textarea).toHaveAttribute('lang', 'gum');
  });

  it('muestra mensaje de error cuando se proporciona la prop error', () => {
    render(<CampoNamtrik label="Lema" value="" error="El lema es obligatorio" />);
    expect(screen.getByRole('alert')).toHaveTextContent('El lema es obligatorio');
  });

  it('muestra texto de ayuda cuando no hay error y se pasa helperText', () => {
    render(<CampoNamtrik label="Lema" value="" helperText="Ingrese el término canónico" />);
    expect(screen.getByText('Ingrese el término canónico')).toBeInTheDocument();
  });

  it('permite pasar un id personalizado y funciona sin label', () => {
    render(<CampoNamtrik id="custom-namtrik-id" value="test" />);
    const input = document.getElementById('custom-namtrik-id');
    expect(input).toBeInTheDocument();
  });

  it('en modo formatting="full" y language="namtrik" renderiza [ɵ], [Ɵ], [B], [I], Vista previa y respeta flex-wrap sin desborde', () => {
    const handleChange = vi.fn();
    render(
      <CampoNamtrik
        label="Contexto Namtrik"
        multiline
        language="namtrik"
        formatting="full"
        value="Nɵ **pɵshik** _kausrɵ_"
        onChange={handleChange}
      />,
    );

    const toolbar = screen.getByRole('toolbar');
    expect(toolbar.className).toContain('flex-wrap');
    expect(toolbar.className).toContain('max-w-full');

    const boldBtn = screen.getByRole('button', { name: /aplicar o quitar negrita/i });
    const italicBtn = screen.getByRole('button', { name: /aplicar o quitar cursiva/i });
    const previewBtn = screen.getByRole('button', { name: /vista previa/i });
    const btnO = screen.getByRole('button', { name: 'Insertar letra minúscula ɵ' });

    expect(boldBtn.className).toContain('min-w-[44px]');
    expect(boldBtn.className).toContain('min-h-[44px]');
    expect(italicBtn.className).toContain('min-w-[44px]');
    expect(italicBtn.className).toContain('min-h-[44px]');

    // Preservación de foco en Android/iOS (preventDefault en pointerdown/mousedown)
    const pdEvent = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    boldBtn.dispatchEvent(pdEvent);
    expect(pdEvent.defaultPrevented).toBe(true);

    const mdEvent = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    btnO.dispatchEvent(mdEvent);
    expect(mdEvent.defaultPrevented).toBe(true);

    fireEvent.click(previewBtn);
    const preview = screen.getByRole('status', { name: /vista previa del formato/i });
    expect(preview.querySelector('strong')?.textContent).toBe('pɵshik');
    expect(preview.querySelector('i:not([lang])')?.textContent).toBe('kausrɵ');
  });

  it('en modo formatting="italic" y language="spanish" muestra únicamente [I], omite [B]/[ɵ]/[Ɵ]/Vista previa y bloquea Ctrl+B', () => {
    const handleChange = vi.fn();
    render(
      <CampoNamtrik
        label="Glosa"
        language="spanish"
        formatting="italic"
        value="Casa Misak"
        onChange={handleChange}
      />,
    );

    const input = screen.getByLabelText('Glosa') as HTMLInputElement;
    expect(input).toHaveAttribute('lang', 'es');
    expect(screen.getByRole('button', { name: /aplicar o quitar cursiva/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /negrita/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /vista previa/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Insertar letra/i })).toBeNull();

    input.setSelectionRange(5, 10);
    fireEvent.keyDown(input, { key: 'b', ctrlKey: true });
    expect(handleChange).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'i', ctrlKey: true });
    expect(handleChange).toHaveBeenCalledWith('Casa _Misak_');
  });

  it('en modo formatting="full" soporta atajo Ctrl+B con selección y cursor centrado sin selección', () => {
    const handleChange = vi.fn();
    render(
      <CampoNamtrik
        label="Explicación"
        multiline
        language="spanish"
        formatting="full"
        value="Casa "
        onChange={handleChange}
      />,
    );

    const textarea = screen.getByLabelText('Explicación') as HTMLTextAreaElement;
    textarea.setSelectionRange(5, 5);
    fireEvent.keyDown(textarea, { key: 'b', ctrlKey: true });
    expect(handleChange).toHaveBeenCalledWith('Casa ****');
  });
});
